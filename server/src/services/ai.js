import { PrismaClient } from '@prisma/client';
import { decrypt } from '../utils/crypto.js';

const prisma = new PrismaClient();

/**
 * Build messages array for AI API call.
 * Includes system prompt and recent history.
 */
export function buildMessages(systemPrompt, historyMessages, userMessage) {
  const messages = [];

  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }

  for (const msg of historyMessages) {
    messages.push({ role: msg.role, content: msg.content });
  }

  messages.push({ role: 'user', content: userMessage });

  return messages;
}

/**
 * Get model config from DB (with decrypted API key).
 */
export async function getModelConfig(modelName) {
  const model = await prisma.modelConfig.findUnique({
    where: { name: modelName },
  });
  if (!model || !model.isActive) return null;

  return {
    ...model,
    apiKey: model.apiKey ? decrypt(model.apiKey) : '',
  };
}

/**
 * Estimate tokens for billing.
 * Rough estimate: ~2 chars per token for Chinese, ~4 chars per token for English.
 */
export function estimateTokens(text) {
  const chineseChars = (text.match(/[一-鿿]/g) || []).length;
  const otherChars = text.length - chineseChars;
  return Math.ceil(chineseChars / 2 + otherChars / 4);
}

/**
 * Stream AI response and return the full response text.
 *
 * @param {string} modelName - e.g. 'deepseek-chat'
 * @param {Array} messages - chat messages array
 * @param {WritableStream} replyStream - Fastify reply.raw for SSE
 * @returns {Promise<{content: string, usage: {prompt_tokens: number, completion_tokens: number}}>}
 */
export async function streamAiResponse(modelName, messages, replyStream) {
  const modelConfig = await getModelConfig(modelName);
  if (!modelConfig) {
    throw new Error(`模型 ${modelName} 不可用`);
  }

  if (!modelConfig.apiKey) {
    // No real API key configured — return a simulated response for dev
    return simulateResponse(messages, replyStream);
  }

  // Real API call
  const response = await fetch(modelConfig.apiEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${modelConfig.apiKey}`,
    },
    body: JSON.stringify({
      model: modelName,
      messages,
      stream: true,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`AI API error ${response.status}: ${errText}`);
  }

  // Parse SSE stream
  let fullContent = '';
  let usage = { prompt_tokens: 0, completion_tokens: 0 };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') break;

      try {
        const parsed = JSON.parse(data);
        const delta = parsed.choices?.[0]?.delta;
        if (delta?.content) {
          fullContent += delta.content;
          // Forward to client
          replyStream.write(`data: ${JSON.stringify({ content: delta.content })}\n\n`);
        }
        if (parsed.usage) {
          usage = parsed.usage;
        }
      } catch (e) {
        // Skip parse errors in stream
      }
    }
  }

  replyStream.write('data: [DONE]\n\n');
  replyStream.end();

  return { content: fullContent, usage };
}

/**
 * Simulated response for development (no real API key needed).
 */
async function simulateResponse(messages, replyStream) {
  const lastMessage = messages[messages.length - 1]?.content || '';

  const simulatedReply = `您好！我是 AI 助手（开发模式）。\n\n您说：「${lastMessage.slice(0, 50)}${lastMessage.length > 50 ? '...' : ''}」\n\n当前为开发环境，尚未配置真实 AI API Key。请在 .env 中配置 API Key 后将自动切换为真实模型。\n\n祝您开发顺利！`;

  // Stream char by char for realistic effect
  for (let i = 0; i < simulatedReply.length; i++) {
    const char = simulatedReply[i];
    replyStream.write(`data: ${JSON.stringify({ content: char })}\n\n`);
    await new Promise(r => setTimeout(r, 30)); // Simulate streaming delay
  }

  replyStream.write('data: [DONE]\n\n');
  replyStream.end();

  return {
    content: simulatedReply,
    usage: { prompt_tokens: 10, completion_tokens: estimateTokens(simulatedReply) },
  };
}
