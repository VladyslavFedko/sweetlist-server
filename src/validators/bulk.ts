import { z } from 'zod';
import { uuid } from './common';

export const BULK_DELETE_MAX = 100;

export const bulkDeleteBody = z.object({
  /** `mine`: delete my own recipes. `received`: remove recipes shared with me from my list (originals stay). */
  scope: z.enum(['mine', 'received']),
  ids: z.array(uuid).min(1).max(BULK_DELETE_MAX),
});
