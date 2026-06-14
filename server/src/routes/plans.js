import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export default async function plansRoutes(app) {
  app.addHook('onRequest', app.authenticate);

  // GET /api/plans — available plans for purchase
  app.get('/', async () => {
    return prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { price: 'asc' },
    });
  });

  // GET /api/user/plans — current user's plan status
  app.get('/user/plans', async (request) => {
    const plans = await prisma.userPlan.findMany({
      where: { userId: request.user.id },
      include: { plan: true },
      orderBy: { expiresAt: 'asc' },
    });
    return plans.map(p => ({
      id: p.id,
      planName: p.plan.name,
      tokensRemaining: p.tokensRemaining,
      tokensIncluded: p.plan.tokensIncluded,
      purchasedAt: p.purchasedAt,
      expiresAt: p.expiresAt,
      isExpired: new Date() > p.expiresAt,
      isEmpty: p.tokensRemaining <= 0,
    }));
  });

  // GET /api/user/transactions — recent 30 days
  app.get('/user/transactions', async (request) => {
    return prisma.transaction.findMany({
      where: {
        userId: request.user.id,
        createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  });

  // GET /api/user/recharge-records
  app.get('/user/recharge-records', async (request) => {
    return prisma.rechargeOrder.findMany({
      where: { userId: request.user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  });
}
