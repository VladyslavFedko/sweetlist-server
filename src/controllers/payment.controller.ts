import type { Request, Response } from 'express';
import { env } from '../config/env';
import { getStripe, paymentsNotConfigured } from '../config/stripe';
import { User } from '../models';
import {
  activateTestPremium,
  cancelSubscription,
  createCheckoutSession,
  handleStripeEvent,
  resumeSubscription,
  syncCheckoutSession,
} from '../services/payment.service';
import { AppError } from '../utils/AppError';
import { currentUser } from '../utils/helpers';
import { userView } from './serializers';

async function freshUser(id: string) {
  const user = await User.findByPk(id);
  if (!user) throw AppError.notFound('User');
  return userView(user);
}

export async function createCheckoutSessionHandler(req: Request, res: Response) {
  res.status(201).json({ data: { url: await createCheckoutSession(currentUser(req)) } });
}

export async function syncSessionHandler(req: Request, res: Response) {
  const user = currentUser(req);
  await syncCheckoutSession(user, req.body.sessionId);
  res.json({ data: await freshUser(user.id) });
}

export async function testActivateHandler(req: Request, res: Response) {
  const user = currentUser(req);
  await activateTestPremium(user);
  res.json({ data: await freshUser(user.id) });
}

export async function cancelSubscriptionHandler(req: Request, res: Response) {
  const user = currentUser(req);
  await cancelSubscription(user);
  res.json({ data: await freshUser(user.id) });
}

export async function resumeSubscriptionHandler(req: Request, res: Response) {
  const user = currentUser(req);
  await resumeSubscription(user);
  res.json({ data: await freshUser(user.id) });
}

/**
 * `POST /api/webhooks/stripe`. The body must still be the raw Buffer (see app.ts) because the signature
 * in the `stripe-signature` header covers the exact bytes Stripe sent.
 */
export async function stripeWebhookHandler(req: Request, res: Response) {
  if (!env.STRIPE_WEBHOOK_SECRET) throw paymentsNotConfigured();
  const signature = req.headers['stripe-signature'];
  if (typeof signature !== 'string') {
    throw AppError.badRequest('Missing stripe-signature header');
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(req.body as Buffer, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new AppError(400, 'INVALID_SIGNATURE', 'Webhook signature verification failed');
  }

  // A thrown error answers 500, so Stripe retries the delivery later.
  await handleStripeEvent(event);
  res.json({ received: true });
}
