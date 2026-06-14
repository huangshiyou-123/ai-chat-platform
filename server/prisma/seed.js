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
