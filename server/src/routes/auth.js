import { PrismaClient } from '@prisma/client';
import { sendSms, generateCode } from '../services/sms.js';

const prisma = new PrismaClient();

export default async function authRoutes(app) {
  // POST /api/auth/send-code
  app.post('/send-code', {
    config: { rateLimit: { max: 1, timeWindow: '1 minute' } }
  }, async (request, reply) => {
    const { phone } = request.body;

    // Validate phone format
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) {
      return reply.status(400).send({ error: '请输入正确的手机号' });
    }

    const code = generateCode();

    // Save code to DB (5 min expiry)
    await prisma.smsCode.create({
      data: {
        phone,
        code,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      }
    });

    await sendSms(phone, code);
    return { ok: true, message: '验证码已发送' };
  });

  // POST /api/auth/login
  app.post('/login', async (request, reply) => {
    const { phone, code } = request.body;

    if (!phone || !code) {
      return reply.status(400).send({ error: '手机号和验证码不能为空' });
    }

    // Find valid, unused code that hasn't expired
    const validCode = await prisma.smsCode.findFirst({
      where: {
        phone,
        code,
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!validCode) {
      return reply.status(400).send({ error: '验证码错误或已过期' });
    }

    // Mark code as used
    await prisma.smsCode.update({
      where: { id: validCode.id },
      data: { used: true },
    });

    // Find or create user
    let user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          phone,
          nickname: `用户${phone.slice(-4)}`,
        }
      });
    }

    // Generate JWT
    const token = app.jwt.sign(
      { id: user.id, phone: user.phone, role: user.role },
      { expiresIn: '7d' }
    );

    return {
      token,
      user: {
        id: user.id,
        phone: user.phone,
        nickname: user.nickname,
        role: user.role,
      }
    };
  });

  // GET /api/auth/me — get current user
  app.get('/me', { onRequest: [app.authenticate] }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: request.user.id },
      select: { id: true, phone: true, nickname: true, role: true, createdAt: true },
    });
    if (!user) {
      return reply.status(404).send({ error: '用户不存在' });
    }
    return user;
  });
}
