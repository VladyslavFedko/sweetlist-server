import type { User } from '../models/user';

/**
 * Public representation of the account owner. The password hash and the Stripe ids are dropped explicitly,
 * so they cannot leak even from an instance loaded with `User.unscoped()`.
 */
export const userView = (user: User) => {
  const { passwordHash: _hash, stripeCustomerId: _customer, stripeSubscriptionId: _subscription, ...rest } =
    user.toJSON() as unknown as Record<string, unknown>;
  return { ...rest, isPremium: user.isPremium };
};
