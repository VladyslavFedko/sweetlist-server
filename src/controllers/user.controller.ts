import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { Op } from 'sequelize';
import { User } from '../models';
import { AppError } from '../utils/AppError';
import { currentUser, removeUploadedFile } from '../utils/helpers';
import { userView } from './serializers';

export async function getMe(req: Request, res: Response) {
  res.json({ data: userView(currentUser(req)) });
}

export async function updateMe(req: Request, res: Response) {
  const user = currentUser(req);
  const { email, username } = req.body;

  if (email && email !== user.email && (await User.count({ where: { email } }))) {
    throw AppError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
  }
  if (username && username !== user.username && (await User.count({ where: { username } }))) {
    throw AppError.conflict('This username is already taken', 'USERNAME_TAKEN');
  }

  await user.update(req.body);
  res.json({ data: userView(user) });
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = req.body;
  const withHash = await User.unscoped().findByPk(currentUser(req).id);
  if (!withHash || !(await bcrypt.compare(currentPassword, withHash.passwordHash))) {
    throw AppError.badRequest('Current password is incorrect');
  }
  await withHash.update({ passwordHash: await bcrypt.hash(newPassword, 12) });
  res.status(204).end();
}

export async function uploadAvatar(req: Request, res: Response) {
  if (!req.file) throw AppError.badRequest('Attach an image in the "avatar" field');
  const user = currentUser(req);
  const previous = user.avatarUrl;
  await user.update({ avatarUrl: `/uploads/avatars/${req.file.filename}` });
  await removeUploadedFile(previous);
  res.json({ data: userView(user) });
}

export async function deleteAvatar(req: Request, res: Response) {
  const user = currentUser(req);
  const previous = user.avatarUrl;
  await user.update({ avatarUrl: null });
  await removeUploadedFile(previous);
  res.json({ data: userView(user) });
}

// Account deletion lives in account.controller.ts; Premium is bought and cancelled through the
// Stripe endpoints in payment.controller.ts (the old mock activate/cancel handlers were removed).

/** Lookup used by the share dialog to confirm a recipient exists ("email або @username"). */
export async function findUserByIdentifier(identifier: string): Promise<User | null> {
  const value = identifier.trim().toLowerCase();
  return User.findOne({
    where: value.startsWith('@') ? { username: value.slice(1) } : { [Op.or]: [{ email: value }, { username: value }] },
  });
}
