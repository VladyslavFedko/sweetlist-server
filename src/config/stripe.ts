import Stripe from 'stripe';
import { AppError } from '../utils/AppError';
import { env } from './env';

let client: Stripe | null = null;

export const isStripeConfigured = () => !!env.STRIPE_SECRET_KEY;

/** No Stripe key outside production: the built-in test checkout takes over, so development needs no setup. */
export const isTestMode = () => !env.STRIPE_SECRET_KEY && env.NODE_ENV !== 'production';

export function paymentsNotConfigured() {
  return new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not configured on this server');
}

/** Lazily created Stripe client (API version = the one pinned by the installed `stripe` package). */
export function getStripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) throw paymentsNotConfigured();
  client ??= new Stripe(env.STRIPE_SECRET_KEY);
  return client;
}

export const isStripeMissing = (err: unknown) => (err as { code?: string } | null)?.code === 'resource_missing';
