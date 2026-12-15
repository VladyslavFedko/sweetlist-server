import { Router } from 'express';
import {
  cancelSubscriptionHandler,
  createCheckoutSessionHandler,
  resumeSubscriptionHandler,
  syncSessionHandler,
  testActivateHandler,
} from '../controllers/payment.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { syncSessionBody } from '../validators/payment';

const router = Router();

router.use(requireAuth);

router.post('/create-checkout-session', createCheckoutSessionHandler);
router.post('/sync-session', validate({ body: syncSessionBody }), syncSessionHandler);
// Development only (no STRIPE_SECRET_KEY, NODE_ENV != production): the built-in test checkout calls this.
router.post('/test-activate', testActivateHandler);
router.post('/cancel-subscription', cancelSubscriptionHandler);
router.post('/resume-subscription', resumeSubscriptionHandler);

export default router;
