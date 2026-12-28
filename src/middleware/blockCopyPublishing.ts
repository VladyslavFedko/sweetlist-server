import type { RequestHandler } from 'express';
import { isCommunityCopy } from '../services/recipeOrigin.service';
import { AppError } from '../utils/AppError';

/**
 * A recipe added from the community ("Додати до моїх рецептів") belongs to the user in the database,
 * but it is somebody else's work: it can be edited and kept, never published again.
 * Runs before `PATCH /recipes/:id` and rejects a request that tries to set `isPublished: true`.
 * Un-publishing (`false`) and every other change pass through.
 */
export const blockPublishingCopies: RequestHandler = async (req, _res, next) => {
  if (req.body?.isPublished !== true) return next();
  if (await isCommunityCopy(req.params.id as string)) {
    throw AppError.forbidden('You cannot publish a recipe you do not own', 'CANNOT_PUBLISH_COPY');
  }
  next();
};
