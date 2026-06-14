import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export default async function adminRoutes(app) {
  // All routes require auth + admin
  app.addHook('onRequest', app.authenticate);
  app.addHook('onRequest', app.requireAdmin);

  // GET /api/admin/users — user list with search & pagination
  app.get('/users', async (request) => {
    const { search = '', page = 1, limit = 20 } = request.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = search
      ? { phone: { contains: search } }
      : {};

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, phone: true, nickname: true, role: true, createdAt: true,
          userPlans: {
            where: { tokensRemaining: { gt: 0 }, expiresAt: { gt: new Date() } },
            select: { tokensRemaining: true },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      users: users.map(u => ({
        ...u,
        balance: u.userPlans.reduce((sum, p) => sum + p.tokensRemaining, 0),
        userPlans: undefined,
      })),
      total,
      page: parseInt(page),
      limit: parseInt(limit),
    };
  });

  // POST /api/admin/recharge — manually recharge a user
  app.post('/recharge', async (request, reply) => {
    const { phone, amount, tokens } = request.body;

    if (!phone || !amount || !tokens) {
      return reply.status(400).send({ error: '手机号、金额和 token 数量不能为空' });
    }

    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      return reply.status(404).send({ error: '用户不存在' });
    }

    // Create a one-time plan (duration: 365 days)
    const plan = await prisma.plan.create({
      data: {
        name: `充值 ${tokens.toLocaleString()} tokens`,
        price: amount,
        tokensIncluded: tokens,
        durationDays: 365,
        isActive: false,
      }
    });

    const userPlan = await prisma.userPlan.create({
      data: {
        userId: user.id,
        planId: plan.id,
        tokensRemaining: tokens,
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }
    });

    await prisma.rechargeOrder.create({
      data: {
        userId: user.id,
        amount,
        tokens,
        status: 'completed',
        createdBy: request.user.id,
      }
    });

    await prisma.transaction.create({
      data: {
        userId: user.id,
        type: 'recharge',
        amount: tokens,
        balanceAfter: tokens,
        note: `管理员充值 ${amount}分 = ${tokens} tokens`,
      }
    });

    return reply.status(201).send({ ok: true, userPlan });
  });

  // GET /api/admin/statistics — dashboard overview
  app.get('/statistics', async () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [totalUsers, todayActiveUsers, todayUsage, todayRecharge] = await Promise.all([
      prisma.user.count(),
      prisma.usageLog.groupBy({
        by: ['userId'],
        where: { createdAt: { gte: today, lt: tomorrow } },
      }).then(rows => rows.length),
      prisma.usageLog.aggregate({
        where: { createdAt: { gte: today, lt: tomorrow } },
        _sum: { cost: true, tokensIn: true, tokensOut: true },
      }),
      prisma.rechargeOrder.aggregate({
        where: { createdAt: { gte: today, lt: tomorrow }, status: 'completed' },
        _sum: { amount: true },
      }),
    ]);

    return {
      totalUsers,
      todayActiveUsers,
      todayTokensConsumed: todayUsage._sum.cost || 0,
      todayTokensIn: todayUsage._sum.tokensIn || 0,
      todayTokensOut: todayUsage._sum.tokensOut || 0,
      todayRevenue: todayRecharge._sum.amount || 0,
    };
  });
}
