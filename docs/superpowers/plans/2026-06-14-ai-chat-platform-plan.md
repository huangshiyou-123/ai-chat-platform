# AI Chat Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a commercial AI chat platform with SMS login, SSE-streamed chat, tiered billing, and admin dashboard.

**Architecture:** Node.js Fastify backend proxies AI API calls via SSE to a Vue 3 frontend. PostgreSQL stores users, conversations, billing data. Manual recharge by admin until payment integration.

**Tech Stack:** Node.js + Fastify, Vue 3 + Element Plus, Prisma ORM + PostgreSQL, JWT auth, Docker Compose

---

## File Structure

```
ai-chat-platform/
├── client/                          # Vue 3 frontend
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── main.js
│       ├── App.vue
│       ├── style.css
│       ├── api/
│       │   └── index.js             # Axios instance + all API calls
│       ├── router/
│       │   └── index.js             # Routes + auth guard
│       ├── stores/
│       │   ├── auth.js              # Pinia: user + token
│       │   └── chat.js              # Pinia: conversations + messages
│       ├── views/
│       │   ├── LoginView.vue        # SMS login
│       │   ├── ChatView.vue         # Main chat layout
│       │   ├── ProfileView.vue      # User plans & records
│       │   └── AdminView.vue        # Admin dashboard
│       └── components/
│           ├── ChatSidebar.vue      # Conversation list
│           ├── ChatWindow.vue       # Message display + SSE
│           ├── MessageBubble.vue    # Single message
│           └── MessageInput.vue     # Input + send
├── server/
│   ├── package.json
│   ├── .env
│   ├── .env.example
│   ├── prisma/
│   │   └── schema.prisma
│   └── src/
│       ├── app.js                   # Fastify entry point
│       ├── config.js                # Env config loader
│       ├── routes/
│       │   ├── auth.js              # /api/auth/*
│       │   ├── chat.js              # /api/chat/*
│       │   ├── plans.js             # /api/plans/*
│       │   └── admin.js             # /api/admin/*
│       ├── services/
│       │   ├── sms.js               # SMS sender (dev: print to console)
│       │   └── ai.js                # AI API adapter
│       ├── middlewares/
│       │   └── auth.js              # JWT verify + admin check
│       └── utils/
│           └── crypto.js            # AES encrypt/decrypt for model API keys
└── docker-compose.yml               # PostgreSQL for dev
```

---

## Phase 1: Project Scaffold + Database + Auth

### Task 1: Initialize project structure

**Files:**
- Create: `server/package.json`
- Create: `server/.env.example`
- Create: `server/.env`
- Create: `server/prisma/schema.prisma`
- Create: `docker-compose.yml`

- [ ] **Step 1: Create server package.json**

```json
{
  "name": "ai-chat-server",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "node --watch src/app.js",
    "start": "node src/app.js",
    "db:migrate": "npx prisma migrate dev --name init",
    "db:push": "npx prisma db push",
    "db:studio": "npx prisma studio"
  },
  "dependencies": {
    "@fastify/cors": "^9.0.1",
    "@fastify/formbody": "^7.4.0",
    "@fastify/jwt": "^8.0.1",
    "@fastify/rate-limit": "^9.1.0",
    "@fastify/static": "^7.0.4",
    "@prisma/client": "^5.15.0",
    "dotenv": "^16.4.5",
    "fastify": "^4.28.0"
  },
  "devDependencies": {
    "prisma": "^5.15.0"
  }
}
```

Run: `cd server && npm install`

- [ ] **Step 2: Create docker-compose.yml for PostgreSQL**

```yaml
version: '3.8'
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ai_chat
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

- [ ] **Step 3: Create .env.example and .env**

`.env.example`:
```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ai_chat"
JWT_SECRET="change-me-to-a-random-string"
AES_KEY="change-me-to-a-32-char-string!!"
ADMIN_PHONES="13800000000"
# AI API keys (encrypted at rest, set via admin panel later)
DEEPSEEK_API_KEY=""
TONGYI_API_KEY=""
ZHIPU_API_KEY=""
```

`.env`:
```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ai_chat"
JWT_SECRET="dev-secret-change-in-production-abc123"
AES_KEY="dev-aes-key-32-chars-long!!"
ADMIN_PHONES="13800000000"
```

- [ ] **Step 4: Create Prisma schema**

`server/prisma/schema.prisma`:
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id        Int      @id @default(autoincrement())
  phone     String   @unique
  role      String   @default("user") // "user" | "admin"
  nickname  String   @default("用户")
  createdAt DateTime @default(now()) @map("created_at")

  conversations Conversation[]
  userPlans     UserPlan[]
  transactions  Transaction[]
  usageLogs     UsageLog[]
  rechargeOrders RechargeOrder[]

  @@map("users")
}

model SmsCode {
  id        Int      @id @default(autoincrement())
  phone     String
  code      String
  used      Boolean  @default(false)
  expiresAt DateTime @map("expires_at")
  createdAt DateTime @default(now()) @map("created_at")

  @@index([phone, code])
  @@map("sms_codes")
}

model Conversation {
  id        Int      @id @default(autoincrement())
  userId    Int      @map("user_id")
  title     String   @default("新对话")
  model     String   @default("deepseek-chat")
  createdAt DateTime @default(now()) @map("created_at")

  user     User      @relation(fields: [userId], references: [id])
  messages Message[]

  @@map("conversations")
}

model Message {
  id             Int      @id @default(autoincrement())
  conversationId Int      @map("conversation_id")
  role           String   // "user" | "assistant"
  content        String
  tokensUsed     Int      @default(0) @map("tokens_used")
  model          String   @default("deepseek-chat")
  createdAt      DateTime @default(now()) @map("created_at")

  conversation Conversation @relation(fields: [conversationId], references: [id])

  @@map("messages")
}

model Plan {
  id             Int    @id @default(autoincrement())
  name           String
  price          Int    // price in fen (分)
  tokensIncluded Int    @map("tokens_included")
  durationDays   Int    @map("duration_days")
  isActive       Boolean @default(true) @map("is_active")

  userPlans UserPlan[]

  @@map("plans")
}

model UserPlan {
  id              Int      @id @default(autoincrement())
  userId          Int      @map("user_id")
  planId          Int      @map("plan_id")
  tokensRemaining Int      @default(0) @map("tokens_remaining")
  purchasedAt     DateTime @default(now()) @map("purchased_at")
  expiresAt       DateTime @map("expires_at")

  user User @relation(fields: [userId], references: [id])
  plan Plan @relation(fields: [planId], references: [id])

  @@map("user_plans")
}

model Transaction {
  id            Int      @id @default(autoincrement())
  userId        Int      @map("user_id")
  type          String   // "recharge" | "consume" | "expire"
  amount        Int      // positive for recharge, negative for consume
  balanceAfter  Int      @map("balance_after")
  note          String   @default("")
  createdAt     DateTime @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id])

  @@map("transactions")
}

model UsageLog {
  id             Int      @id @default(autoincrement())
  userId         Int      @map("user_id")
  model          String
  tokensIn       Int      @map("tokens_in")
  tokensOut      Int      @map("tokens_out")
  cost           Int      // tokens consumed (for billing)
  conversationId Int      @map("conversation_id")
  createdAt      DateTime @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id])

  @@map("usage_logs")
}

model RechargeOrder {
  id        Int      @id @default(autoincrement())
  userId    Int      @map("user_id")
  amount    Int      // amount in fen
  tokens    Int
  status    String   @default("pending") // "pending" | "completed"
  createdBy Int      @map("created_by")  // admin user id
  createdAt DateTime @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id])

  @@map("recharge_orders")
}

model ModelConfig {
  id              Int    @id @default(autoincrement())
  name            String @unique   // e.g. "deepseek-chat"
  displayName     String @map("display_name")  // e.g. "DeepSeek 对话"
  provider        String           // "deepseek" | "tongyi" | "zhipu"
  apiEndpoint     String @map("api_endpoint")
  apiKey          String @map("api_key")  // AES encrypted
  pricePer1kInput Int    @default(0) @map("price_per_1k_input")   // price in fen per 1k input tokens
  pricePer1kOutput Int   @default(0) @map("price_per_1k_output")  // price in fen per 1k output tokens
  isActive        Boolean @default(true) @map("is_active")

  @@map("model_configs")
}
```

- [ ] **Step 5: Run database migration**

Run:
```bash
cd server
docker-compose up -d
npx prisma migrate dev --name init
```

Expected: migration created and applied successfully.

- [ ] **Step 6: Commit**

```bash
git add server/ docker-compose.yml
git commit -m "feat: project scaffold with Prisma schema and Docker Compose"
```

---

### Task 2: Server bootstrap and config

**Files:**
- Create: `server/src/config.js`
- Create: `server/src/app.js`

- [ ] **Step 1: Create config loader**

`server/src/config.js`:
```js
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '..', '.env') });

export const config = {
  port: process.env.PORT || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  aesKey: process.env.AES_KEY || 'dev-aes-key-32-chars-long!!',
  adminPhones: (process.env.ADMIN_PHONES || '').split(',').map(s => s.trim()),
};
```

- [ ] **Step 2: Create Fastify app**

`server/src/app.js`:
```js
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
```

- [ ] **Step 3: Start server and test health endpoint**

Run: `node src/app.js`
Then: `curl http://localhost:3000/api/health`

Expected: `{"ok":true,"time":"..."}`

- [ ] **Step 4: Commit**

```bash
git add server/src/
git commit -m "feat: Fastify bootstrap with config and health check"
```

---

### Task 3: SMS service and crypto utility

**Files:**
- Create: `server/src/services/sms.js`
- Create: `server/src/utils/crypto.js`

- [ ] **Step 1: Create crypto utility for API key encryption**

`server/src/utils/crypto.js`:
```js
import crypto from 'crypto';
import { config } from '../config.js';

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;

// Ensure key is exactly 32 bytes
function getKey() {
  const key = Buffer.from(config.aesKey, 'utf8');
  if (key.length >= 32) return key.subarray(0, 32);
  return Buffer.concat([key, Buffer.alloc(32 - key.length, 0)]);
}

export function encrypt(text) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

export function decrypt(combined) {
  const [ivHex, encryptedHex] = combined.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const encrypted = Buffer.from(encryptedHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}
```

- [ ] **Step 2: Create SMS service (development version)**

`server/src/services/sms.js`:
```js
/**
 * SMS service.
 * In DEVELOPMENT, just logs the code to console.
 * In PRODUCTION, replace with Aliyun/Tencent SMS API.
 */
export async function sendSms(phone, code) {
  if (process.env.NODE_ENV === 'production') {
    // TODO: Integrate Aliyun SMS API
    // const res = await fetch('https://dysmsapi.aliyuncs.com/...');
    // return res.json();
    console.log(`[SMS PROD] Sending code ${code} to ${phone}`);
  } else {
    console.log(`\n========================================`);
    console.log(`📱 SMS to ${phone}: Your verification code is ${code}`);
    console.log(`========================================\n`);
  }
  return { ok: true };
}

/**
 * Generate a random 6-digit verification code.
 */
export function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}
```

- [ ] **Step 3: Quick test crypto utility**

Run: `node -e "import('./src/utils/crypto.js').then(m => { const enc = m.encrypt('test-secret'); console.log('encrypted:', enc); console.log('decrypted:', m.decrypt(enc)); })"`

Expected: decrypt matches 'test-secret'

- [ ] **Step 4: Commit**

```bash
git add server/src/services/sms.js server/src/utils/crypto.js
git commit -m "feat: SMS service and crypto utility"
```

---

### Task 4: Auth middleware (JWT + admin role)

**Files:**
- Create: `server/src/middlewares/auth.js`

- [ ] **Step 1: Create auth middleware**

`server/src/middlewares/auth.js`:
```js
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
```

- [ ] **Step 2: Register middleware in app.js**

Add to `server/src/app.js`, after the jwt plugin registration:

```js
import authPlugin from './middlewares/auth.js';
await app.register(authPlugin);
```

- [ ] **Step 3: Commit**

```bash
git add server/src/middlewares/ server/src/app.js
git commit -m "feat: JWT auth and admin middleware"
```

---

### Task 5: Auth routes (SMS login)

**Files:**
- Create: `server/src/routes/auth.js`
- Modify: `server/src/app.js:28-31` (uncomment auth route registration)

- [ ] **Step 1: Create auth routes**

`server/src/routes/auth.js`:
```js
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
```

- [ ] **Step 2: Register route in app.js**

In `server/src/app.js`, uncomment or add:
```js
import authRoutes from './routes/auth.js';
await app.register(authRoutes, { prefix: '/api/auth' });
```

- [ ] **Step 3: Test auth flow**

Start server, then test with curl:

```bash
# 1. Send code
curl -X POST http://localhost:3000/api/auth/send-code \
  -H "Content-Type: application/json" \
  -d '{"phone":"13800000001"}'

# Check server console for the code (printed by dev SMS service)

# 2. Login with code
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phone":"13800000001","code":"123456"}'

# 3. Get current user (replace TOKEN with actual token)
curl http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer TOKEN"
```

Expected: login returns JWT token + user object; /me returns user info.

- [ ] **Step 4: Commit**

```bash
git add server/src/routes/auth.js server/src/app.js
git commit -m "feat: SMS auth routes (send-code, login, me)"
```

---

### Task 6: Admin user seeder

**Files:**
- Create: `server/prisma/seed.js`
- Modify: `server/package.json` (add seed script)

- [ ] **Step 1: Create seed script**

`server/prisma/seed.js`:
```js
import { PrismaClient } from '@prisma/client';
import { config } from '../src/config.js';

const prisma = new PrismaClient();

async function main() {
  // Create admin users from env config
  for (const phone of config.adminPhones) {
    if (!phone) continue;
    await prisma.user.upsert({
      where: { phone },
      update: { role: 'admin' },
      create: { phone, nickname: '管理员', role: 'admin' },
    });
    console.log(`✅ Admin user: ${phone}`);
  }

  // Seed default models
  const defaultModels = [
    {
      name: 'deepseek-chat',
      displayName: 'DeepSeek 对话',
      provider: 'deepseek',
      apiEndpoint: 'https://api.deepseek.com/v1/chat/completions',
      apiKey: '', // Set via admin panel or .env
      pricePer1kInput: 0,
      pricePer1kOutput: 0,
    },
    {
      name: 'deepseek-reasoner',
      displayName: 'DeepSeek 推理',
      provider: 'deepseek',
      apiEndpoint: 'https://api.deepseek.com/v1/chat/completions',
      apiKey: '',
      pricePer1kInput: 0,
      pricePer1kOutput: 0,
    },
  ];

  for (const model of defaultModels) {
    await prisma.modelConfig.upsert({
      where: { name: model.name },
      update: {},
      create: model,
    });
    console.log(`✅ Model: ${model.name}`);
  }

  // Seed default plans
  const defaultPlans = [
    { name: '体验包', price: 999, tokensIncluded: 100000, durationDays: 30 },
    { name: '标准包', price: 2999, tokensIncluded: 500000, durationDays: 30 },
    { name: '畅享包', price: 4999, tokensIncluded: 1000000, durationDays: 30 },
  ];

  for (const plan of defaultPlans) {
    await prisma.plan.create({ data: plan });
    console.log(`✅ Plan: ${plan.name}`);
  }
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
```

- [ ] **Step 2: Add seed script to package.json**

In `server/package.json`, add to scripts:
```json
"db:seed": "node prisma/seed.js"
```

- [ ] **Step 3: Run seed**

```bash
cd server
node prisma/seed.js
```

Expected: admin user, models, and plans created.

- [ ] **Step 4: Commit**

```bash
git add server/prisma/seed.js server/package.json
git commit -m "feat: database seeder for admin users, models, and plans"
```

---

## Phase 2: AI Model Adapter + SSE Chat Proxy

### Task 7: AI model adapter service

**Files:**
- Create: `server/src/services/ai.js`

- [ ] **Step 1: Create AI service**

`server/src/services/ai.js`:
```js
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
```

- [ ] **Step 2: Quick test AI service**

Run: `node -e "import('./src/services/ai.js').then(m => console.log(m.estimateTokens('你好世界hello world')))"`

Expected: approximate token count printed.

- [ ] **Step 3: Commit**

```bash
git add server/src/services/ai.js
git commit -m "feat: AI model adapter with SSE streaming"
```

---

### Task 8: Chat routes (SSE send + conversation CRUD)

**Files:**
- Create: `server/src/routes/chat.js`
- Modify: `server/src/app.js` (register chat routes)

- [ ] **Step 1: Create chat routes**

`server/src/routes/chat.js`:
```js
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
```

- [ ] **Step 2: Register chat routes in app.js**

Add to `server/src/app.js`:
```js
import chatRoutes from './routes/chat.js';
await app.register(chatRoutes, { prefix: '/api/chat' });
```

- [ ] **Step 3: Test chat flow**

```bash
# 1. Login to get token
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phone":"13800000001","code":"123456"}' | jq -r '.token')

# 2. Create conversation
curl -X POST http://localhost:3000/api/chat/conversations \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"测试对话"}'

# 3. Send message (SSE stream)
curl -N -X POST http://localhost:3000/api/chat/conversations/1/send \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message":"你好，介绍一下你自己"}'
```

Expected: streamed response with simulated AI reply (or real if API key configured).

- [ ] **Step 4: Commit**

```bash
git add server/src/routes/chat.js server/src/app.js
git commit -m "feat: chat routes with SSE streaming and token billing"
```

---

### Task 9: Plans and user info routes

**Files:**
- Create: `server/src/routes/plans.js`
- Modify: `server/src/app.js` (register plans routes)

- [ ] **Step 1: Create plans routes**

`server/src/routes/plans.js`:
```js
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
```

- [ ] **Step 2: Register in app.js**

Add to `server/src/app.js`:
```js
import plansRoutes from './routes/plans.js';
await app.register(plansRoutes, { prefix: '/api/plans' });
```

- [ ] **Step 3: Commit**

```bash
git add server/src/routes/plans.js server/src/app.js
git commit -m "feat: plans, user plans, and transaction routes"
```

---

## Phase 3: Admin Dashboard

### Task 10: Admin routes

**Files:**
- Create: `server/src/routes/admin.js`
- Modify: `server/src/app.js` (register admin routes)

- [ ] **Step 1: Create admin routes**

`server/src/routes/admin.js`:
```js
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export default async function adminRoutes(app) {
  // All routes require admin
  app.addHook('onRequest', [app.authenticate, app.requireAdmin]);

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
```

- [ ] **Step 2: Register in app.js**

Add to `server/src/app.js`:
```js
import adminRoutes from './routes/admin.js';
await app.register(adminRoutes, { prefix: '/api/admin' });
```

- [ ] **Step 3: Test admin endpoints**

```bash
# Login as admin (phone from ADMIN_PHONES in .env)
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phone":"13800000000","code":"123456"}' | jq -r '.token')

# Recharge a user
curl -X POST http://localhost:3000/api/admin/recharge \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"phone":"13800000001","amount":999,"tokens":100000}'

# Get statistics
curl http://localhost:3000/api/admin/statistics \
  -H "Authorization: Bearer $TOKEN"
```

Expected: recharge creates plan + order + transaction; stats return numbers.

- [ ] **Step 4: Commit**

```bash
git add server/src/routes/admin.js server/src/app.js
git commit -m "feat: admin routes (users, recharge, statistics)"
```

---

## Phase 4: Vue 3 Frontend

### Task 11: Vue project scaffold

**Files:**
- Create: `client/package.json`
- Create: `client/vite.config.js`
- Create: `client/index.html`
- Create: `client/src/main.js`
- Create: `client/src/App.vue`
- Create: `client/src/style.css`

- [ ] **Step 1: Create package.json**

`client/package.json`:
```json
{
  "name": "ai-chat-client",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "vue": "^3.4.0",
    "vue-router": "^4.3.0",
    "pinia": "^2.1.7",
    "element-plus": "^2.7.0",
    "@element-plus/icons-vue": "^2.3.1",
    "axios": "^1.7.0",
    "marked": "^12.0.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.0.0",
    "vite": "^5.3.0"
  }
}
```

Run: `cd client && npm install`

- [ ] **Step 2: Create vite.config.js**

`client/vite.config.js`:
```js
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
```

- [ ] **Step 3: Create index.html**

`client/index.html`:
```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI 对话助手</title>
</head>
<body>
  <div id="app"></div>
  <script type="module" src="/src/main.js"></script>
</body>
</html>
```

- [ ] **Step 4: Create main.js**

`client/src/main.js`:
```js
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import App from './App.vue';
import router from './router/index.js';
import './style.css';

const app = createApp(App);

// Register all Element Plus icons
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}

app.use(createPinia());
app.use(router);
app.use(ElementPlus, { locale: /* zhCn will be lazy loaded */ undefined });

app.mount('#app');
```

- [ ] **Step 5: Create App.vue**

`client/src/App.vue`:
```vue
<template>
  <router-view />
</template>

<script setup>
// App root — layout controlled by router-view
</script>
```

- [ ] **Step 6: Create style.css**

`client/src/style.css`:
```css
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #app {
  height: 100%;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC',
    'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
}

/* Markdown rendering in chat */
.message-content p {
  margin: 0.5em 0;
}
.message-content pre {
  background: #1e1e1e;
  color: #d4d4d4;
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 13px;
}
.message-content code {
  background: #f0f0f0;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 13px;
}
.message-content pre code {
  background: none;
  padding: 0;
}
```

- [ ] **Step 7: Verify dev server starts**

Run: `cd client && npm run dev`
Open: `http://localhost:5173`

Expected: blank page, no errors.

- [ ] **Step 8: Commit**

```bash
git add client/
git commit -m "feat: Vue 3 + Element Plus scaffold"
```

---

### Task 12: Router, API layer, and auth store

**Files:**
- Create: `client/src/router/index.js`
- Create: `client/src/api/index.js`
- Create: `client/src/stores/auth.js`

- [ ] **Step 1: Create router**

`client/src/router/index.js`:
```js
import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/LoginView.vue'),
    meta: { guest: true },
  },
  {
    path: '/',
    name: 'Chat',
    component: () => import('../views/ChatView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('../views/ProfileView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/admin',
    name: 'Admin',
    component: () => import('../views/AdminView.vue'),
    meta: { requiresAuth: true, requiresAdmin: true },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// Navigation guard
router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');

  if (to.meta.requiresAuth && !token) {
    return next('/login');
  }

  if (to.meta.requiresAdmin && user?.role !== 'admin') {
    return next('/');
  }

  if (to.meta.guest && token) {
    return next('/');
  }

  next();
});

export default router;
```

- [ ] **Step 2: Create API layer**

`client/src/api/index.js`:
```js
import axios from 'axios';
import { ElMessage } from 'element-plus';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

// Request interceptor — attach token
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor — handle 401
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// === Auth API ===
export const authApi = {
  sendCode: (phone) => api.post('/auth/send-code', { phone }),
  login: (phone, code) => api.post('/auth/login', { phone, code }),
  me: () => api.get('/auth/me'),
};

// === Chat API ===
export const chatApi = {
  getConversations: () => api.get('/chat/conversations'),
  createConversation: (data) => api.post('/chat/conversations', data),
  getMessages: (id) => api.get(`/chat/conversations/${id}/messages`),
  deleteConversation: (id) => api.delete(`/chat/conversations/${id}`),
  // SSE — returns raw fetch for streaming
  sendMessage: (conversationId, message, token) => {
    return fetch(`/api/chat/conversations/${conversationId}/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ message }),
    });
  },
};

// === Plans API ===
export const plansApi = {
  getPlans: () => api.get('/plans'),
  getUserPlans: () => api.get('/plans/user/plans'),
  getTransactions: () => api.get('/plans/user/transactions'),
  getRechargeRecords: () => api.get('/plans/user/recharge-records'),
};

// === Admin API ===
export const adminApi = {
  getUsers: (params) => api.get('/admin/users', { params }),
  recharge: (data) => api.post('/admin/recharge', data),
  getStatistics: () => api.get('/admin/statistics'),
};

export default api;
```

- [ ] **Step 3: Create auth store**

`client/src/stores/auth.js`:
```js
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { authApi } from '../api/index.js';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('token') || '');
  const user = ref(JSON.parse(localStorage.getItem('user') || 'null'));

  const isLoggedIn = computed(() => !!token.value);
  const isAdmin = computed(() => user.value?.role === 'admin');

  async function sendCode(phone) {
    await authApi.sendCode(phone);
  }

  async function login(phone, code) {
    const { data } = await authApi.login(phone, code);
    token.value = data.token;
    user.value = data.user;
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    return data;
  }

  function logout() {
    token.value = '';
    user.value = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }

  return { token, user, isLoggedIn, isAdmin, sendCode, login, logout };
});
```

- [ ] **Step 4: Commit**

```bash
git add client/src/router/ client/src/api/ client/src/stores/
git commit -m "feat: router, API layer, and auth store"
```

---

### Task 13: Login view

**Files:**
- Create: `client/src/views/LoginView.vue`

- [ ] **Step 1: Create LoginView.vue**

`client/src/views/LoginView.vue`:
```vue
<template>
  <div class="login-container">
    <div class="login-card">
      <h1 class="login-title">AI 对话助手</h1>
      <p class="login-subtitle">登录即注册，开始智能对话之旅</p>

      <el-form ref="formRef" :model="form" :rules="rules" size="large" @submit.prevent="handleLogin">
        <el-form-item prop="phone">
          <el-input
            v-model="form.phone"
            placeholder="请输入手机号"
            :prefix-icon="Phone"
            maxlength="11"
          />
        </el-form-item>

        <el-form-item prop="code">
          <div class="code-row">
            <el-input v-model="form.code" placeholder="验证码" maxlength="6" />
            <el-button
              :disabled="countdown > 0"
              @click="sendCode"
              class="code-btn"
            >
              {{ countdown > 0 ? `${countdown}秒后重发` : '获取验证码' }}
            </el-button>
          </div>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" native-type="submit" :loading="loading" class="login-btn">
            登录 / 注册
          </el-button>
        </el-form-item>
      </el-form>

      <p class="login-tip">首次登录将自动创建账号</p>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { Phone } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '../stores/auth.js';

const router = useRouter();
const authStore = useAuthStore();

const form = reactive({ phone: '', code: '' });
const loading = ref(false);
const countdown = ref(0);
const formRef = ref(null);

const rules = {
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确', trigger: 'blur' },
  ],
  code: [
    { required: true, message: '请输入验证码', trigger: 'blur' },
    { min: 6, max: 6, message: '验证码为6位数字', trigger: 'blur' },
  ],
};

async function sendCode() {
  try {
    await formRef.value.validateField('phone');
  } catch {
    return;
  }

  try {
    await authStore.sendCode(form.phone);
    ElMessage.success('验证码已发送');
    countdown.value = 60;
    const timer = setInterval(() => {
      countdown.value--;
      if (countdown.value <= 0) clearInterval(timer);
    }, 1000);
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '发送失败，请稍后重试');
  }
}

async function handleLogin() {
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    await authStore.login(form.phone, form.code);
    ElMessage.success('登录成功');
    router.push('/');
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '登录失败');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.login-card {
  background: #fff;
  border-radius: 16px;
  padding: 48px 40px;
  width: 400px;
  max-width: 90vw;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.15);
}

.login-title {
  text-align: center;
  font-size: 28px;
  color: #303133;
  margin-bottom: 8px;
}

.login-subtitle {
  text-align: center;
  color: #909399;
  margin-bottom: 32px;
  font-size: 14px;
}

.code-row {
  display: flex;
  gap: 12px;
  width: 100%;
}

.code-btn {
  white-space: nowrap;
  min-width: 120px;
}

.login-btn {
  width: 100%;
}

.login-tip {
  text-align: center;
  color: #c0c4cc;
  font-size: 12px;
  margin-top: 16px;
}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add client/src/views/LoginView.vue
git commit -m "feat: login page with SMS verification"
```

---

### Task 14: Chat components and view

**Files:**
- Create: `client/src/stores/chat.js`
- Create: `client/src/components/ChatSidebar.vue`
- Create: `client/src/components/MessageBubble.vue`
- Create: `client/src/components/MessageInput.vue`
- Create: `client/src/components/ChatWindow.vue`
- Create: `client/src/views/ChatView.vue`

- [ ] **Step 1: Create chat store**

`client/src/stores/chat.js`:
```js
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { chatApi } from '../api/index.js';

export const useChatStore = defineStore('chat', () => {
  const conversations = ref([]);
  const currentConversationId = ref(null);
  const messages = ref([]);
  const isStreaming = ref(false);
  const selectedModel = ref('deepseek-chat');

  async function loadConversations() {
    const { data } = await chatApi.getConversations();
    conversations.value = data;
  }

  async function createConversation(title, model) {
    const { data } = await chatApi.createConversation({ title, model: model || selectedModel.value });
    conversations.value.unshift(data);
    return data;
  }

  async function loadMessages(conversationId) {
    const { data } = await chatApi.getMessages(conversationId);
    messages.value = data;
  }

  async function sendMessage(content) {
    if (!currentConversationId.value) {
      const conv = await createConversation('新对话', selectedModel.value);
      currentConversationId.value = conv.id;
    }

    // Add user message to UI immediately
    messages.value.push({
      id: Date.now(),
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    });

    // Add placeholder AI message
    const aiMsgId = Date.now() + 1;
    messages.value.push({
      id: aiMsgId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
    });

    isStreaming.value = true;

    const token = localStorage.getItem('token');
    const response = await chatApi.sendMessage(currentConversationId.value, content, token);

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || '发送失败');
    }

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
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (parsed.content) {
            const aiMsg = messages.value.find(m => m.id === aiMsgId);
            if (aiMsg) aiMsg.content += parsed.content;
          }
        } catch (e) {
          if (e.message) throw e;
        }
      }
    }

    isStreaming.value = false;
    // Reload to get real message IDs from backend
    await loadMessages(currentConversationId.value);
  }

  async function deleteConversation(id) {
    await chatApi.deleteConversation(id);
    conversations.value = conversations.value.filter(c => c.id !== id);
    if (currentConversationId.value === id) {
      currentConversationId.value = null;
      messages.value = [];
    }
  }

  function switchConversation(id) {
    currentConversationId.value = id;
    loadMessages(id);
  }

  return {
    conversations, currentConversationId, messages, isStreaming, selectedModel,
    loadConversations, createConversation, loadMessages, sendMessage,
    deleteConversation, switchConversation,
  };
});
```

- [ ] **Step 2: Create ChatSidebar.vue**

`client/src/components/ChatSidebar.vue`:
```vue
<template>
  <div class="sidebar">
    <div class="sidebar-header">
      <el-button type="primary" @click="$emit('newChat')" :icon="Plus" class="new-chat-btn">
        新对话
      </el-button>
    </div>

    <div class="conversation-list">
      <div
        v-for="conv in conversations"
        :key="conv.id"
        :class="['conv-item', { active: conv.id === activeId }]"
        @click="$emit('select', conv.id)"
      >
        <span class="conv-title">{{ conv.title }}</span>
        <el-popconfirm
          title="确定删除此对话？"
          @confirm.stop="$emit('delete', conv.id)"
        >
          <template #reference>
            <el-button :icon="Delete" circle size="small" text @click.stop />
          </template>
        </el-popconfirm>
      </div>

      <el-empty v-if="conversations.length === 0" description="暂无对话" :image-size="60" />
    </div>

    <div class="sidebar-footer">
      <div class="token-info">
        <span>剩余 Token: {{ balance?.toLocaleString() || '--' }}</span>
      </div>
      <el-button text @click="$router.push('/profile')">个人中心</el-button>
      <el-button v-if="isAdmin" text type="warning" @click="$router.push('/admin')">
        管理后台
      </el-button>
    </div>
  </div>
</template>

<script setup>
import { Plus, Delete } from '@element-plus/icons-vue';

defineProps({
  conversations: Array,
  activeId: Number,
  balance: Number,
  isAdmin: Boolean,
});

defineEmits(['newChat', 'select', 'delete']);
</script>

<style scoped>
.sidebar {
  width: 280px;
  height: 100%;
  background: #f5f7fa;
  display: flex;
  flex-direction: column;
  border-right: 1px solid #e4e7ed;
}

.sidebar-header {
  padding: 16px;
}

.new-chat-btn {
  width: 100%;
}

.conversation-list {
  flex: 1;
  overflow-y: auto;
  padding: 0 8px;
}

.conv-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  margin-bottom: 4px;
  transition: background 0.2s;
}

.conv-item:hover, .conv-item.active {
  background: #e8eaed;
}

.conv-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  font-size: 14px;
}

.sidebar-footer {
  padding: 12px 16px;
  border-top: 1px solid #e4e7ed;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.token-info {
  width: 100%;
  font-size: 13px;
  color: #606266;
  margin-bottom: 4px;
}
</style>
```

- [ ] **Step 3: Create MessageBubble.vue**

`client/src/components/MessageBubble.vue`:
```vue
<template>
  <div :class="['message-bubble', role]">
    <div class="message-avatar">
      <el-avatar :size="32" v-if="role === 'user'" :icon="UserFilled" />
      <el-avatar :size="32" v-else style="background: #409eff">
        AI
      </el-avatar>
    </div>
    <div class="message-body">
      <div class="message-content" v-html="renderedContent" />
      <div v-if="role === 'assistant' && content === ''" class="typing-indicator">
        <span></span><span></span><span></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { UserFilled } from '@element-plus/icons-vue';
import { marked } from 'marked';

const props = defineProps({
  role: String,
  content: String,
});

const renderedContent = computed(() => {
  if (!props.content) return '';
  return marked.parse(props.content);
});
</script>

<style scoped>
.message-bubble {
  display: flex;
  gap: 12px;
  padding: 16px 20px;
  max-width: 800px;
  margin: 0 auto;
}

.message-bubble.user {
  flex-direction: row-reverse;
}

.message-body {
  flex: 1;
  min-width: 0;
}

.message-content {
  line-height: 1.7;
  font-size: 15px;
}

.typing-indicator {
  display: flex;
  gap: 4px;
  padding: 8px 0;
}

.typing-indicator span {
  width: 8px;
  height: 8px;
  background: #409eff;
  border-radius: 50%;
  animation: bounce 1.4s infinite ease-in-out both;
}

.typing-indicator span:nth-child(1) { animation-delay: -0.32s; }
.typing-indicator span:nth-child(2) { animation-delay: -0.16s; }

@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); }
  40% { transform: scale(1); }
}
</style>
```

- [ ] **Step 4: Create MessageInput.vue**

`client/src/components/MessageInput.vue`:
```vue
<template>
  <div class="message-input-container">
    <div class="model-selector">
      <el-select v-model="selectedModel" size="small" style="width: 180px">
        <el-option label="DeepSeek 对话" value="deepseek-chat" />
        <el-option label="DeepSeek 推理" value="deepseek-reasoner" />
      </el-select>
    </div>
    <div class="input-row">
      <el-input
        v-model="inputText"
        type="textarea"
        :rows="3"
        placeholder="输入消息，Enter 发送，Shift+Enter 换行"
        @keydown.enter.exact.prevent="handleSend"
        :disabled="disabled"
        resize="none"
      />
      <el-button
        type="primary"
        :icon="Promotion"
        @click="handleSend"
        :loading="disabled"
        :disabled="!inputText.trim()"
        class="send-btn"
      >
        发送
      </el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { Promotion } from '@element-plus/icons-vue';
import { useChatStore } from '../stores/chat.js';

const chatStore = useChatStore();
const inputText = ref('');

const selectedModel = computed({
  get: () => chatStore.selectedModel,
  set: (v) => chatStore.selectedModel = v,
});

const disabled = computed(() => chatStore.isStreaming);

const emit = defineEmits(['send']);

function handleSend() {
  const text = inputText.value.trim();
  if (!text || disabled.value) return;
  emit('send', text);
  inputText.value = '';
}
</script>

<style scoped>
.message-input-container {
  border-top: 1px solid #e4e7ed;
  padding: 12px 20px 16px;
  background: #fff;
}

.model-selector {
  margin-bottom: 8px;
}

.input-row {
  display: flex;
  gap: 12px;
  align-items: flex-end;
}

.send-btn {
  height: 62px;
  width: 80px;
}
</style>
```

- [ ] **Step 5: Create ChatWindow.vue**

`client/src/components/ChatWindow.vue`:
```vue
<template>
  <div class="chat-window">
    <div class="messages-area" ref="messagesEl">
      <div v-if="messages.length === 0 && !isStreaming" class="empty-state">
        <h2>AI 对话助手</h2>
        <p>选择或创建一个对话开始聊天</p>
      </div>

      <MessageBubble
        v-for="msg in messages"
        :key="msg.id"
        :role="msg.role"
        :content="msg.content"
      />
    </div>

    <MessageInput @send="$emit('send', $event)" />
  </div>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue';
import MessageBubble from './MessageBubble.vue';
import MessageInput from './MessageInput.vue';

const props = defineProps({
  messages: Array,
  isStreaming: Boolean,
});

defineEmits(['send']);

const messagesEl = ref(null);

// Auto-scroll when new messages arrive
watch(
  () => [props.messages.length, props.messages.at(-1)?.content],
  () => {
    nextTick(() => {
      if (messagesEl.value) {
        messagesEl.value.scrollTop = messagesEl.value.scrollHeight;
      }
    });
  },
  { deep: true }
);
</script>

<style scoped>
.chat-window {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #fff;
}

.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 20px 0;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #909399;
}

.empty-state h2 {
  font-size: 24px;
  color: #303133;
  margin-bottom: 8px;
}
</style>
```

- [ ] **Step 6: Create ChatView.vue**

`client/src/views/ChatView.vue`:
```vue
<template>
  <div class="chat-layout">
    <ChatSidebar
      :conversations="chatStore.conversations"
      :activeId="chatStore.currentConversationId"
      :balance="balance"
      :isAdmin="authStore.isAdmin"
      @newChat="handleNewChat"
      @select="chatStore.switchConversation"
      @delete="chatStore.deleteConversation"
    />
    <ChatWindow
      :messages="chatStore.messages"
      :isStreaming="chatStore.isStreaming"
      @send="handleSend"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import ChatSidebar from '../components/ChatSidebar.vue';
import ChatWindow from '../components/ChatWindow.vue';
import { useAuthStore } from '../stores/auth.js';
import { useChatStore } from '../stores/chat.js';
import { plansApi } from '../api/index.js';

const authStore = useAuthStore();
const chatStore = useChatStore();
const router = useRouter();
const balance = ref(0);

async function loadBalance() {
  try {
    const { data } = await plansApi.getUserPlans();
    balance.value = data
      .filter(p => !p.isExpired)
      .reduce((sum, p) => sum + p.tokensRemaining, 0);
  } catch { /* ignore */ }
}

async function handleNewChat() {
  const conv = await chatStore.createConversation('新对话');
  chatStore.switchConversation(conv.id);
}

async function handleSend(text) {
  try {
    await chatStore.sendMessage(text);
    await loadBalance();
  } catch (err) {
    ElMessage.error(err.message || '发送失败');
  }
}

onMounted(async () => {
  await chatStore.loadConversations();
  await loadBalance();
});
</script>

<style scoped>
.chat-layout {
  display: flex;
  height: 100vh;
}
</style>
```

- [ ] **Step 7: Commit**

```bash
git add client/src/stores/chat.js client/src/components/ client/src/views/ChatView.vue
git commit -m "feat: chat sidebar, message bubbles, input, and chat view"
```

---

### Task 15: Profile and Admin views

**Files:**
- Create: `client/src/views/ProfileView.vue`
- Create: `client/src/views/AdminView.vue`

- [ ] **Step 1: Create ProfileView.vue**

`client/src/views/ProfileView.vue`:
```vue
<template>
  <div class="profile-page">
    <el-header style="display:flex;align-items:center;justify-content:space-between">
      <h2>个人中心</h2>
      <el-button @click="$router.push('/')" :icon="ArrowLeft">返回对话</el-button>
    </el-header>

    <el-main>
      <!-- Plan cards -->
      <h3>我的套餐</h3>
      <el-row :gutter="16" style="margin-bottom: 24px">
        <el-col v-for="p in plans" :key="p.id" :span="8">
          <el-card :class="{ expired: p.isExpired || p.isEmpty }">
            <template #header>{{ p.planName }}</template>
            <p>剩余 Token: <strong>{{ p.tokensRemaining.toLocaleString() }}</strong></p>
            <p>总量: {{ p.tokensIncluded.toLocaleString() }}</p>
            <p>有效期至: {{ new Date(p.expiresAt).toLocaleDateString() }}</p>
            <el-tag v-if="p.isExpired" type="danger" size="small">已过期</el-tag>
            <el-tag v-else-if="p.isEmpty" type="warning" size="small">已用完</el-tag>
            <el-tag v-else type="success" size="small">使用中</el-tag>
          </el-card>
        </el-col>
        <el-empty v-if="plans.length === 0" description="暂无套餐" />
      </el-row>

      <!-- Transaction history -->
      <h3 style="margin-bottom: 12px">消费记录（近 30 天）</h3>
      <el-table :data="transactions" stripe>
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }">
            <el-tag :type="row.type === 'recharge' ? 'success' : 'info'" size="small">
              {{ row.type === 'recharge' ? '充值' : row.type === 'consume' ? '消费' : '过期' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="amount" label="数量" width="120">
          <template #default="{ row }">{{ row.amount > 0 ? '+' : '' }}{{ row.amount.toLocaleString() }}</template>
        </el-table-column>
        <el-table-column prop="note" label="备注" />
        <el-table-column prop="createdAt" label="时间" width="180">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
      </el-table>
    </el-main>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { ArrowLeft } from '@element-plus/icons-vue';
import { plansApi } from '../api/index.js';

const plans = ref([]);
const transactions = ref([]);

onMounted(async () => {
  const [plansRes, txRes] = await Promise.all([
    plansApi.getUserPlans(),
    plansApi.getTransactions(),
  ]);
  plans.value = plansRes.data;
  transactions.value = txRes.data;
});
</script>

<style scoped>
.profile-page {
  min-height: 100vh;
  background: #f5f7fa;
}

.expired {
  opacity: 0.6;
}
</style>
```

- [ ] **Step 2: Create AdminView.vue**

`client/src/views/AdminView.vue`:
```vue
<template>
  <div class="admin-page">
    <el-header style="display:flex;align-items:center;justify-content:space-between">
      <h2>管理后台</h2>
      <el-button @click="$router.push('/')" :icon="ArrowLeft">返回对话</el-button>
    </el-header>

    <el-main>
      <!-- Stats cards -->
      <el-row :gutter="16" style="margin-bottom: 24px">
        <el-col :span="6">
          <el-statistic-card title="总用户" :value="stats.totalUsers" />
        </el-col>
        <el-col :span="6">
          <el-statistic-card title="今日活跃" :value="stats.todayActiveUsers" />
        </el-col>
        <el-col :span="6">
          <el-statistic-card title="今日消耗 Token" :value="stats.todayTokensConsumed?.toLocaleString()" />
        </el-col>
        <el-col :span="6">
          <el-statistic-card title="今日收入 (分)" :value="stats.todayRevenue?.toLocaleString()" />
        </el-col>
      </el-row>

      <!-- Recharge dialog -->
      <el-dialog v-model="rechargeVisible" title="手动充值" width="400px">
        <el-form :model="rechargeForm" label-width="100px">
          <el-form-item label="手机号">
            <el-input v-model="rechargeForm.phone" disabled />
          </el-form-item>
          <el-form-item label="金额 (分)">
            <el-input-number v-model="rechargeForm.amount" :min="1" />
          </el-form-item>
          <el-form-item label="Token 数量">
            <el-input-number v-model="rechargeForm.tokens" :min="1" :step="10000" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="rechargeVisible = false">取消</el-button>
          <el-button type="primary" @click="doRecharge" :loading="recharging">确认充值</el-button>
        </template>
      </el-dialog>

      <!-- User table -->
      <h3 style="margin-bottom: 12px">用户管理</h3>
      <div style="margin-bottom: 12px">
        <el-input
          v-model="search"
          placeholder="搜索手机号"
          style="width: 240px"
          clearable
          @change="loadUsers"
        />
      </div>
      <el-table :data="users" stripe v-loading="loadingUsers">
        <el-table-column prop="phone" label="手机号" width="140" />
        <el-table-column prop="nickname" label="昵称" width="120" />
        <el-table-column prop="role" label="角色" width="80">
          <template #default="{ row }">
            <el-tag :type="row.role === 'admin' ? 'danger' : ''" size="small">{{ row.role }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="balance" label="剩余 Token" width="140">
          <template #default="{ row }">{{ row.balance?.toLocaleString() || 0 }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100">
          <template #default="{ row }">
            <el-button size="small" type="primary" @click="openRecharge(row)">充值</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="page"
        :total="total"
        :page-size="20"
        layout="prev, pager, next"
        @current-change="loadUsers"
        style="margin-top: 16px; justify-content: center"
      />
    </el-main>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { ArrowLeft } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { adminApi } from '../api/index.js';

// Stats
const stats = ref({});
async function loadStats() {
  const { data } = await adminApi.getStatistics();
  stats.value = data;
}

// Users
const users = ref([]);
const search = ref('');
const page = ref(1);
const total = ref(0);
const loadingUsers = ref(false);
async function loadUsers() {
  loadingUsers.value = true;
  const { data } = await adminApi.getUsers({ search: search.value, page: page.value, limit: 20 });
  users.value = data.users;
  total.value = data.total;
  loadingUsers.value = false;
}

// Recharge
const rechargeVisible = ref(false);
const recharging = ref(false);
const rechargeForm = reactive({ phone: '', amount: 999, tokens: 100000 });

function openRecharge(user) {
  rechargeForm.phone = user.phone;
  rechargeForm.amount = 999;
  rechargeForm.tokens = 100000;
  rechargeVisible.value = true;
}

async function doRecharge() {
  recharging.value = true;
  try {
    await adminApi.recharge(rechargeForm);
    ElMessage.success('充值成功');
    rechargeVisible.value = false;
    loadUsers();
    loadStats();
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '充值失败');
  } finally {
    recharging.value = false;
  }
}

onMounted(() => {
  loadStats();
  loadUsers();
});
</script>

<style scoped>
.admin-page {
  min-height: 100vh;
  background: #f5f7fa;
}
</style>
```

- [ ] **Step 3: Create ElStatisticCard (simple inline component)**

Add to `client/src/main.js` before `app.mount()`:
```js
// Simple statistic card component
app.component('ElStatisticCard', {
  props: { title: String, value: [String, Number] },
  template: `
    <div style="background:#fff;padding:20px;border-radius:8px;text-align:center">
      <div style="font-size:14px;color:#909399;margin-bottom:8px">{{ title }}</div>
      <div style="font-size:28px;font-weight:bold;color:#303133">{{ value || '--' }}</div>
    </div>
  `,
});
```

- [ ] **Step 4: Commit**

```bash
git add client/src/views/ProfileView.vue client/src/views/AdminView.vue client/src/main.js
git commit -m "feat: profile page and admin dashboard"
```

---

## Phase 5: Integration Test & Polish

### Task 16: End-to-end test and fixes

- [ ] **Step 1: Start full stack**

```bash
# Terminal 1: Start PostgreSQL
docker-compose up -d

# Terminal 2: Start server
cd server && npm run dev

# Terminal 3: Start client
cd client && npm run dev
```

- [ ] **Step 2: Manual E2E test checklist**

Run through each flow:

| # | Flow | Steps |
|---|------|-------|
| 1 | Login | Open http://localhost:5173 → redirected to /login → enter phone → get code → check server console → enter code → login |
| 2 | Admin recharge | Login as admin → go to /admin → find the test user → recharge 100000 tokens |
| 3 | Chat | Go to / → click "新对话" → type message → send → verify streamed response |
| 4 | Profile | Go to /profile → verify plans show, transactions show |
| 5 | Model select | Switch model in dropdown → send message → verify |

- [ ] **Step 3: Fix any issues found**

Fix and commit each issue separately.

- [ ] **Step 4: Commit (after fixes)**

```bash
git add -A
git commit -m "fix: E2E test fixes"
```

---

## Phase 6: Deployment

### Task 17: Production config and Nginx setup

**Files:**
- Create: `server/.env.production.example`
- Create: `nginx.conf`

- [ ] **Step 1: Create production env template**

`server/.env.production.example`:
```
DATABASE_URL="postgresql://user:password@localhost:5432/ai_chat"
JWT_SECRET="generate-a-random-64-char-string"
AES_KEY="generate-a-random-32-char-string!!"
ADMIN_PHONES="your-admin-phone"
NODE_ENV="production"
DEEPSEEK_API_KEY="sk-your-real-key"
```

- [ ] **Step 2: Create Nginx config**

`nginx.conf`:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    # Redirect to HTTPS (after SSL setup)
    # return 301 https://$host$request_uri;

    # Frontend static files
    root /var/www/ai-chat/client/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # API proxy
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_cache_bypass $http_upgrade;

        # SSE support — disable buffering
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding on;
    }
}
```

- [ ] **Step 3: Build and deploy checklist**

```bash
# Build frontend
cd client && npm run build

# Copy to server
scp -r client/dist/ user@server:/var/www/ai-chat/client/
scp server/ user@server:/var/www/ai-chat/
scp nginx.conf user@server:/etc/nginx/sites-available/ai-chat

# On server:
cd /var/www/ai-chat/server
npm install --production
npx prisma migrate deploy
npx prisma db seed     # creates admin + models + plans
pm2 start src/app.js --name ai-chat
sudo ln -s /etc/nginx/sites-available/ai-chat /etc/nginx/sites-enabled/
sudo nginx -t && sudo nginx -s reload
```

- [ ] **Step 4: Commit**

```bash
git add server/.env.production.example nginx.conf
git commit -m "feat: production config and Nginx setup"
```

---

> **实现到此结束。** 共计 17 个任务，覆盖从项目初始化到部署上线的完整链路。
