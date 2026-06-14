import Fastify from 'fastify';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import { config } from './config.js';

const app = Fastify({ logger: true });

// Plugins
await app.register(cors, { origin: true, credentials: true });
await app.register(formbody);
await app.register(jwt, { secret: config.jwtSecret });
await app.register(rateLimit, { max: 100, timeWindow: '1 minute' });

// Health check
app.get('/api/health', async () => ({ ok: true, time: new Date().toISOString() }));

// Routes (will register in later tasks)
// await app.register(import('./routes/auth.js'), { prefix: '/api/auth' });
// await app.register(import('./routes/chat.js'), { prefix: '/api/chat' });
// await app.register(import('./routes/plans.js'), { prefix: '/api/plans' });
// await app.register(import('./routes/admin.js'), { prefix: '/api/admin' });

// Start
try {
  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(`Server running at http://localhost:${config.port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
