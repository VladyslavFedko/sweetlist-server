import type { Request, Response } from 'express';
import { bulkDeleteRecipes } from '../services/recipeBulk.service';
import { currentUser } from '../utils/helpers';

export async function bulkDeleteHandler(req: Request, res: Response) {
  const { scope, ids } = req.body as { scope: 'mine' | 'received'; ids: string[] };
  res.json({ data: await bulkDeleteRecipes(currentUser(req), scope, ids) });
}
