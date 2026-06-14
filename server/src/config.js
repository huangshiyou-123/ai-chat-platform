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
  adminPhones: (process.env.ADMIN_PHONES || '').split(',').map(s => s.trim()).filter(Boolean),
};
