import { Router } from 'express';
import {
  copyRecipeHandler,
  getCommunityRecipeHandler,
  listCommunityHandler,
  rateRecipeHandler,
  removeRatingHandler,
} from '../controllers/community.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { communityListQuery, rateRecipeBody } from '../validators/community';
import { idParams } from '../validators/common';

const router = Router();

router.use(requireAuth);

router.get('/recipes', validate({ query: communityListQuery }), listCommunityHandler);
router.get('/recipes/:id', validate({ params: idParams }), getCommunityRecipeHandler);
router.put('/recipes/:id/rating', validate({ params: idParams, body: rateRecipeBody }), rateRecipeHandler);
router.delete('/recipes/:id/rating', validate({ params: idParams }), removeRatingHandler);
router.post('/recipes/:id/copy', validate({ params: idParams }), copyRecipeHandler);

export default router;
