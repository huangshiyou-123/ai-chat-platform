import { PrismaClient } from '@prisma/client';
import { buildMessages, streamAiResponse, estimateTokens } from '../services/ai.js';

const prisma = new PrismaClient();

export default async function chatRoutes(app) {
  // All routes require auth
  app.addHook('onRequest', app.authenticate);

  // GET /api/chat/conversations
  app.get('/conversations', async (request) => {
    const conversations = await prisma.conversation.findMany({
      where: { userId: request.user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, model: true, createdAt: true },
    });
    return conversations;
  });

  // POST /api/chat/conversations
  app.post('/conversations', async (request, reply) => {
    const { title, model } = request.body;
    const conversation = await prisma.conversation.create({
      data: {
        userId: request.user.id,
        title: title || '新对话',
        model: model || 'deepseek-chat',
      }
    });
    return reply.status(201).send(conversation);
  });

  // GET /api/chat/conversations/:id/messages
  app.get('/conversations/:id/messages', async (request, reply) => {
    const { id } = request.params;

    // Verify ownership
    const conv = await prisma.conversation.findUnique({ where: { id: parseInt(id) } });
    if (!conv || conv.userId !== request.user.id) {
      return reply.status(404).send({ error: '对话不存在' });
    }

    const messages = await prisma.message.findMany({
      where: { conversationId: parseInt(id) },
      orderBy: { createdAt: 'asc' },
    });
    return messages;
  });

  // POST /api/chat/conversations/:id/send — SSE stream (core endpoint)
  app.post('/conversations/:id/send', async (request, reply) => {
    const { id } = request.params;
    const { message } = request.body;

    if (!message?.trim()) {
      return reply.status(400).send({ error: '消息不能为空' });
    }

    // Verify ownership
    const conv = await prisma.conversation.findUnique({ where: { id: parseInt(id) } });
    if (!conv || conv.userId !== request.user.id) {
      return reply.status(404).send({ error: '对话不存在' });
    }

    // Check balance: sum tokens_remaining from all active user plans
    const activePlans = await prisma.userPlan.findMany({
      where: {
        userId: request.user.id,
        tokensRemaining: { gt: 0 },
        expiresAt: { gt: new Date() },
      },
    });

    const totalBalance = activePlans.reduce((sum, p) => sum + p.tokensRemaining, 0);
    if (totalBalance <= 0) {
      return reply.status(402).send({ error: '余额不足，请充值' });
    }

    // Save user message
    const userTokens = estimateTokens(message);
    await prisma.message.create({
      data: {
        conversationId: parseInt(id),
        role: 'user',
        content: message,
        tokensUsed: userTokens,
        model: conv.model,
      }
    });

    // Build context: last 20 messages as history
    const history = await prisma.message.findMany({
      where: { conversationId: parseInt(id) },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });

    // Set up SSE response headers
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    try {
      const messages = buildMessages(
        '你是一个有用的 AI 助手，请用中文回答用户的问题。',
        history.slice(0, -1), // exclude the user message we just saved
        message
      );

      const result = await streamAiResponse(conv.model, messages, reply.raw);

      // Save AI response
      const aiTokens = estimateTokens(result.content);
      const totalCost = userTokens + aiTokens;

      await prisma.message.create({
        data: {
          conversationId: parseInt(id),
          role: 'assistant',
          content: result.content,
          tokensUsed: aiTokens,
          model: conv.model,
        }
      });

      // Deduct from user plans (FIFO: oldest plan first)
      let remainingCost = totalCost;
      for (const plan of activePlans.sort((a, b) => a.expiresAt - b.expiresAt)) {
        if (remainingCost <= 0) break;
        const deduct = Math.min(plan.tokensRemaining, remainingCost);
        await prisma.userPlan.update({
          where: { id: plan.id },
          data: { tokensRemaining: plan.tokensRemaining - deduct },
        });
        remainingCost -= deduct;
      }

      // Log transactions
      await prisma.transaction.create({
        data: {
          userId: request.user.id,
          type: 'consume',
          amount: -totalCost,
          balanceAfter: totalBalance - totalCost,
          note: `对话 #${id}`,
        }
      });

      // Log usage
      await prisma.usageLog.create({
        data: {
          userId: request.user.id,
          model: conv.model,
          tokensIn: userTokens,
          tokensOut: aiTokens,
          cost: totalCost,
          conversationId: parseInt(id),
        }
      });

      // Update conversation title if first message
      if (history.length === 0) {
        const title = message.slice(0, 30) + (message.length > 30 ? '...' : '');
        await prisma.conversation.update({
          where: { id: parseInt(id) },
          data: { title },
        });
      }

    } catch (err) {
      // If stream fails, send error via SSE
      console.error('AI stream error:', err);
      if (!reply.raw.writableEnded) {
        reply.raw.write(`data: ${JSON.stringify({ error: 'AI 服务暂时不可用，请稍后重试' })}\n\n`);
        reply.raw.write('data: [DONE]\n\n');
        reply.raw.end();
      }
    }
  });

  // DELETE /api/chat/conversations/:id
  app.delete('/conversations/:id', async (request, reply) => {
    const { id } = request.params;
    const conv = await prisma.conversation.findUnique({ where: { id: parseInt(id) } });
    if (!conv || conv.userId !== request.user.id) {
      return reply.status(404).send({ error: '对话不存在' });
    }

    // Delete messages first, then conversation
    await prisma.message.deleteMany({ where: { conversationId: parseInt(id) } });
    await prisma.conversation.delete({ where: { id: parseInt(id) } });
    return { ok: true };
  });
}
