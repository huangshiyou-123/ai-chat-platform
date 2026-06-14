/**
 * Fastify plugin: adds authenticate() and requireAdmin() decorators.
 */
export default async function authPlugin(app) {
  // Verify JWT and attach user to request
  app.decorate('authenticate', async function (request, reply) {
    try {
      await request.jwtVerify();
    } catch (err) {
      reply.status(401).send({ error: '请先登录' });
    }
  });

  // Require admin role
  app.decorate('requireAdmin', async function (request, reply) {
    if (request.user?.role !== 'admin') {
      reply.status(403).send({ error: '权限不足' });
    }
  });
}
