import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  WEB_URL: z.string().default('http://localhost:3000'),
  UPLOAD_DIR: z.string().default('uploads'),

  // Payments. Nothing is required in development: without STRIPE_SECRET_KEY the app uses a built-in
  // test checkout (see docs/payments.md). In production set STRIPE_SECRET_KEY to take real payments.
  STRIPE_SECRET_KEY: z.string().startsWith('sk_', 'STRIPE_SECRET_KEY must start with "sk_"').optional(),
  /** Optional: only needed to learn about renewals and cancellations made on Stripe's side. */
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_', 'STRIPE_WEBHOOK_SECRET must start with "whsec_"').optional(),
  /** Optional: an existing recurring Price. By default the monthly price below is created inline. */
  STRIPE_PRICE_ID: z.string().startsWith('price_', 'STRIPE_PRICE_ID must start with "price_"').optional(),
  PREMIUM_PRICE: z.coerce.number().positive().default(4.99),
  PREMIUM_CURRENCY: z.string().length(3).toLowerCase().default('usd'),
});

// An empty value in .env ("STRIPE_SECRET_KEY=") counts as "not set".
const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));
const parsed = schema.safeParse(raw);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
