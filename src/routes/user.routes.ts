import { Router } from 'express';
import { deleteAccount } from '../controllers/account.controller';
import {
  changePassword,
  deleteAvatar,
  getMe,
  updateMe,
  uploadAvatar,
} from '../controllers/user.controller';
import { requireAuth } from '../middleware/auth';
import { imageUpload } from '../middleware/upload';
import { validate } from '../middleware/validate';
import { changePasswordBody, deleteAccountBody, updateProfileBody } from '../validators/auth';

const router = Router();
const avatarUpload = imageUpload('avatars', 5);

router.use(requireAuth);

// Premium is no longer toggled here: it is bought and cancelled through /api/payments (Stripe).
router.get('/me', getMe);
router.patch('/me', validate({ body: updateProfileBody }), updateMe);
router.delete('/me', validate({ body: deleteAccountBody }), deleteAccount);
router.put('/me/password', validate({ body: changePasswordBody }), changePassword);
router.post('/me/avatar', avatarUpload.single('avatar'), uploadAvatar);
router.delete('/me/avatar', deleteAvatar);

export default router;
