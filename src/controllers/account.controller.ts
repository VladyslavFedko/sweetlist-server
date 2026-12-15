import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { User } from '../models';
import { cancelSubscriptionImmediately } from '../services/payment.service';
import { AppError } from '../utils/AppError';
import { currentUser, removeUploadedFile } from '../utils/helpers';

/**
 * `DELETE /api/users/me` (body: `{ password }`).
 *
 * Order matters: the password is verified, then billing is stopped, and only then is the account removed,
 * so a payment-provider failure leaves everything as it was. The user's recipes are kept: the foreign key
 * `recipes.authorId` is ON DELETE SET NULL, so they show up as written by a "deleted user". Recipes shared
 * with others stay visible to them; the user's ratings, copies, received shares and shopping list are removed.
 * Sessions are stateless JWTs: once the user row is gone, the token no longer resolves to an account.
 */
export async function deleteAccount(req: Request, res: Response) {
  const user = currentUser(req);

  const withHash = await User.unscoped().findByPk(user.id, { attributes: ['id', 'passwordHash'] });
  const valid = !!withHash && (await bcrypt.compare(String(req.body.password ?? req.body.currentPassword ?? ''), withHash.passwordHash));
  if (!valid) throw new AppError(400, 'INVALID_PASSWORD', 'Password is incorrect');

  await cancelSubscriptionImmediately(user.id);
  await removeUploadedFile(user.avatarUrl);
  await user.destroy();
  res.status(204).end();
}
