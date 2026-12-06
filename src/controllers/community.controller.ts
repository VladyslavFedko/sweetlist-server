import type { Request, Response } from 'express';
import { currentUser, pageMeta, parsedQuery } from '../utils/helpers';
import {
  CommunityQuery,
  copyToMine,
  getCommunityRecipe,
  listCommunity,
  rateRecipe,
  removeRating,
} from '../services/community.service';

export async function listCommunityHandler(req: Request, res: Response) {
  const query = parsedQuery<CommunityQuery>(res);
  const { data, total } = await listCommunity(currentUser(req), query);
  res.json({ data, meta: pageMeta(query.page, query.limit, total) });
}

export async function getCommunityRecipeHandler(req: Request, res: Response) {
  res.json({ data: await getCommunityRecipe(currentUser(req), req.params.id as string) });
}

/** Creates or changes the caller's rating (1–5 stars, optional comment). */
export async function rateRecipeHandler(req: Request, res: Response) {
  res.json({ data: await rateRecipe(currentUser(req), req.params.id as string, req.body) });
}

export async function removeRatingHandler(req: Request, res: Response) {
  res.json({ data: await removeRating(currentUser(req), req.params.id as string) });
}

/** 201 when a new copy was created, 200 when the recipe had already been added. */
export async function copyRecipeHandler(req: Request, res: Response) {
  const result = await copyToMine(currentUser(req), req.params.id as string);
  res.status(result.created ? 201 : 200).json({ data: result });
}
