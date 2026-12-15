import { Op } from 'sequelize';
import type Stripe from 'stripe';
import { env } from '../config/env';
import { getStripe, isStripeConfigured, isStripeMissing, isTestMode, paymentsNotConfigured } from '../config/stripe';
import { Recipe, User } from '../models';
import { AppError } from '../utils/AppError';

/** Statuses in which the user keeps Premium until the end of the paid period ("past_due" = Stripe is still retrying). */
const LIVE: Stripe.Subscription.Status[] = ['active', 'trialing', 'past_due'];
/** Statuses that end Premium immediately. */
const DEAD: Stripe.Subscription.Status[] = ['canceled', 'incomplete_expired', 'unpaid'];

const customerIdOf = (sub: Stripe.Subscription) => (typeof sub.customer === 'string' ? sub.customer : sub.customer.id);

/** End of the current paid period (the field moved to the subscription items in newer Stripe API versions). */
function periodEnd(sub: Stripe.Subscription): Date {
  const item = sub.items?.data?.[0] as unknown as { current_period_end?: number } | undefined;
  const seconds = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  return new Date((seconds ?? 0) * 1000);
}

async function account(userId: string): Promise<User> {
  // unscoped: the default scope hides the Stripe ids this module needs
  const user = await User.unscoped().findByPk(userId);
  if (!user) throw AppError.notFound('User');
  return user;
}

// ---------- state sync (used by the webhook and by the success page) ----------

/** Mirrors a Stripe subscription onto the user: Premium until the end of the paid period. Idempotent. */
export async function applySubscription(userId: string, sub: Stripe.Subscription): Promise<void> {
  if (DEAD.includes(sub.status)) return endPremium(userId, sub.id);
  if (!LIVE.includes(sub.status)) return; // "incomplete": the first payment has not gone through yet
  await User.unscoped().update(
    {
      stripeCustomerId: customerIdOf(sub),
      stripeSubscriptionId: sub.id,
      premiumUntil: periodEnd(sub),
      premiumCancelAtPeriodEnd: sub.cancel_at_period_end,
    },
    { where: { id: userId } },
  );
}

/** Premium is over: publications are hidden again (not deleted), like when a Premium period simply runs out. */
async function endPremium(userId: string, subscriptionId: string): Promise<void> {
  const user = await User.unscoped().findByPk(userId);
  // An older subscription ending after the user already started a new one must not switch Premium off.
  if (!user || (user.stripeSubscriptionId && user.stripeSubscriptionId !== subscriptionId)) return;
  await user.update({ premiumUntil: null, stripeSubscriptionId: null, premiumCancelAtPeriodEnd: false });
  await Recipe.update({ isPublished: false, publishedAt: null }, { where: { authorId: userId, isPublished: true } });
}

async function userIdFor(sub: Stripe.Subscription): Promise<string | null> {
  if (sub.metadata?.userId) return sub.metadata.userId;
  const user = await User.unscoped().findOne({
    where: { [Op.or]: [{ stripeSubscriptionId: sub.id }, { stripeCustomerId: customerIdOf(sub) }] },
  });
  return user?.id ?? null;
}

/** Handles a verified webhook event. Every branch is idempotent because Stripe retries and may reorder deliveries. */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== 'subscription' || !session.subscription) return;
      const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription.id;
      const sub = await getStripe().subscriptions.retrieve(subscriptionId);
      const userId = session.client_reference_id ?? (await userIdFor(sub));
      if (userId) await applySubscription(userId, sub);
      return;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const userId = await userIdFor(sub);
      if (!userId) return;
      if (event.type === 'customer.subscription.deleted') await endPremium(userId, sub.id);
      else await applySubscription(userId, sub);
      return;
    }
    default:
      return; // other event types are not subscribed to
  }
}

// ---------- user-initiated actions ----------

/** Creates a Stripe Checkout session for the Premium plan and returns the hosted payment page URL. */
export async function createCheckoutSession(user: User): Promise<string> {
  const owner = await account(user.id);
  if (owner.isPremium && !owner.premiumCancelAtPeriodEnd) {
    throw AppError.conflict('You already have an active Premium subscription', 'ALREADY_PREMIUM');
  }
  // Development without Stripe: the web app's own "test checkout" page (no card, no account needed).
  if (isTestMode()) return `${env.WEB_URL}/payment/test-checkout`;
  if (!isStripeConfigured()) throw paymentsNotConfigured();

  const session = await getStripe().checkout.sessions.create({
    mode: 'subscription',
    // The monthly price is created inline, so there is no product or price to set up in the Stripe dashboard.
    line_items: [
      env.STRIPE_PRICE_ID
        ? { price: env.STRIPE_PRICE_ID, quantity: 1 }
        : {
            quantity: 1,
            price_data: {
              currency: env.PREMIUM_CURRENCY,
              unit_amount: Math.round(env.PREMIUM_PRICE * 100),
              recurring: { interval: 'month' },
              product_data: { name: 'SweetList Premium' },
            },
          },
    ],
    client_reference_id: owner.id,
    metadata: { userId: owner.id },
    subscription_data: { metadata: { userId: owner.id } },
    ...(owner.stripeCustomerId ? { customer: owner.stripeCustomerId } : { customer_email: owner.email }),
    success_url: `${env.WEB_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.WEB_URL}/payment/cancel`,
  });
  if (!session.url) throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Stripe did not return a checkout URL');
  return session.url;
}

/**
 * Called by the success page with the `session_id` from the redirect. It makes Premium appear immediately,
 * even when the webhook has not arrived yet (or cannot reach a local server).
 */
export async function syncCheckoutSession(user: User, sessionId: string): Promise<void> {
  let session: Stripe.Checkout.Session;
  try {
    session = await getStripe().checkout.sessions.retrieve(sessionId, { expand: ['subscription'] });
  } catch (err) {
    if (isStripeMissing(err)) throw AppError.notFound('Checkout session');
    throw err;
  }
  if (session.client_reference_id !== user.id) {
    throw AppError.forbidden('This checkout session belongs to another account');
  }
  const sub = session.subscription;
  if (session.status === 'complete' && sub && typeof sub !== 'string') await applySubscription(user.id, sub);
}

/** Test-mode Premium has no Stripe subscription, so cancelling/resuming only flips the local flag. */
async function toggleRenewal(user: User, cancelAtPeriodEnd: boolean): Promise<void> {
  const owner = await account(user.id);
  if (!owner.stripeSubscriptionId) {
    if (isTestMode() && owner.isPremium) {
      await owner.update({ premiumCancelAtPeriodEnd: cancelAtPeriodEnd });
      return;
    }
    throw new AppError(409, 'NO_SUBSCRIPTION', 'There is no active subscription');
  }
  const sub = await getStripe().subscriptions.update(owner.stripeSubscriptionId, { cancel_at_period_end: cancelAtPeriodEnd });
  await applySubscription(user.id, sub);
}

/** "Скасувати підписку": stops renewal; Premium stays until the paid period ends. */
export const cancelSubscription = (user: User) => toggleRenewal(user, true);

export const resumeSubscription = (user: User) => toggleRenewal(user, false);

/** Test checkout ("Оплатити (тест)"): grants 30 days of Premium. Only exists outside production without Stripe keys. */
export async function activateTestPremium(user: User): Promise<void> {
  if (!isTestMode()) throw AppError.forbidden('Test payments are disabled', 'TEST_PAYMENTS_DISABLED');
  const owner = await account(user.id);
  const from = owner.isPremium && owner.premiumUntil ? owner.premiumUntil : new Date();
  await owner.update({
    premiumUntil: new Date(from.getTime() + 30 * 24 * 60 * 60 * 1000),
    premiumCancelAtPeriodEnd: false,
  });
}

/** Account deletion: billing is stopped first, so a failure here leaves the account untouched. */
export async function cancelSubscriptionImmediately(userId: string): Promise<void> {
  const owner = await account(userId);
  if (!owner.stripeSubscriptionId) return;
  if (!isStripeConfigured()) throw paymentsNotConfigured();
  const stripe = getStripe();
  try {
    const sub = await stripe.subscriptions.retrieve(owner.stripeSubscriptionId);
    if (sub.status !== 'canceled') await stripe.subscriptions.cancel(owner.stripeSubscriptionId);
  } catch (err) {
    if (isStripeMissing(err)) return; // already gone on Stripe's side
    throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Could not cancel the subscription. Please try again.');
  }
}
