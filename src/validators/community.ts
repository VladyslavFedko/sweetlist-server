import { z } from 'zod';
import { RATING_COMMENT_MAX } from '../models/recipeRating';
import { pagination } from './common';

export const COMMUNITY_SORTS = ['rating_desc', 'rating_asc', 'title_asc', 'title_desc'] as const;

export const communityListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  tag: z.string().trim().max(30).optional(),
  /** "4★ і вище" -> 4. */
  minRating: z.coerce.number().int().min(1).max(5).optional(),
  sort: z.enum(COMMUNITY_SORTS).default('rating_desc'),
  ...pagination,
});

export const rateRecipeBody = z.object({
  value: z.number().int().min(1).max(5),
  /** Optional short comment ("До 300 символів"); an empty string is stored as no comment. */
  comment: z
    .string()
    .trim()
    .max(RATING_COMMENT_MAX)
    .nullish()
    .transform((v) => (v ? v : null)),
});
