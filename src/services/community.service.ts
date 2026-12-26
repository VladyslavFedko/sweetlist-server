import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  Attributes,
  Includeable,
  Op,
  Order,
  UniqueConstraintError,
  WhereOptions,
  col,
  fn,
  literal,
  where as sqlWhere,
} from 'sequelize';
import type { z } from 'zod';
import { env } from '../config/env';
import {
  Ingredient,
  Recipe,
  RecipeCopy,
  RecipeRating,
  RecipeStep,
  RecipeTag,
  Tag,
  User,
  sequelize,
} from '../models';
import { AppError } from '../utils/AppError';
import { escapeLike, isPremium, removeUploadedFile, slugify } from '../utils/helpers';
import type { communityListQuery, rateRecipeBody } from '../validators/community';

export type CommunityQuery = z.infer<typeof communityListQuery>;
export type RateInput = z.infer<typeof rateRecipeBody>;

// Aggregates are computed in SQL so that "sort by rating" and "4★ and higher" work with pagination.
const AVG_SQL =
  '(SELECT COALESCE(AVG(rr."value"), 0)::float FROM "recipe_ratings" AS rr WHERE rr."recipeId" = "Recipe"."id")';
const COUNT_SQL = '(SELECT COUNT(*)::int FROM "recipe_ratings" AS rr WHERE rr."recipeId" = "Recipe"."id")';

const ratingAttributes = {
  exclude: ['shareToken' as const],
  include: [
    [literal(AVG_SQL), 'ratingAverage'] as [ReturnType<typeof literal>, string],
    [literal(COUNT_SQL), 'ratingCount'] as [ReturnType<typeof literal>, string],
  ],
};

const authorInclude: Includeable = {
  model: User,
  as: 'author',
  attributes: ['id', 'name', 'username', 'avatarUrl'],
};
const tagsInclude: Includeable = {
  model: Tag,
  as: 'tags',
  attributes: ['id', 'name'],
  through: { attributes: [] },
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Adding a community recipe to your own book is a Premium feature; browsing and rating are open to everyone. */
function assertCanAddToOwn(user: User) {
  if (!isPremium(user)) {
    throw AppError.forbidden('Adding community recipes to your own requires Premium', 'PREMIUM_REQUIRED');
  }
}

/** What the signed-in user has already done with these recipes (their rating, their copy). */
async function viewerState(user: User, recipeIds: string[]) {
  const mine = new Map<string, RecipeRating>();
  const copies = new Map<string, string>();
  if (!recipeIds.length) return { mine, copies };
  const [ratings, copied] = await Promise.all([
    RecipeRating.findAll({ where: { userId: user.id, recipeId: { [Op.in]: recipeIds } } }),
    RecipeCopy.findAll({ where: { userId: user.id, sourceRecipeId: { [Op.in]: recipeIds } } }),
  ]);
  for (const r of ratings) mine.set(r.recipeId as string, r);
  for (const c of copied) copies.set(c.sourceRecipeId as string, c.copyRecipeId as string);
  return { mine, copies };
}

type ViewerState = Awaited<ReturnType<typeof viewerState>>;

function communityView(recipe: Recipe, state: ViewerState) {
  const json = recipe.toJSON() as unknown as Record<string, unknown>;
  delete json.shareToken;
  const id = json.id as string;
  const mine = state.mine.get(id);
  return {
    ...json,
    ratingAverage: round1(Number(json.ratingAverage ?? 0)),
    ratingCount: Number(json.ratingCount ?? 0),
    myRating: mine?.value ?? null,
    myComment: mine?.comment ?? null,
    addedRecipeId: state.copies.get(id) ?? null,
    access: 'catalog' as const,
  };
}

// ---------- queries ----------

export async function listCommunity(user: User, query: CommunityQuery) {
  const { q, tag, minRating, sort, page, limit } = query;

  // Other pastry chefs' published recipes only: you cannot rate or "add" your own.
  // (`<> id` alone would drop recipes whose author deleted their account, i.e. authorId IS NULL)
  const conditions: WhereOptions<Attributes<Recipe>>[] = [
    { isPublished: true },
    { [Op.or]: [{ authorId: null }, { authorId: { [Op.ne]: user.id } }] },
  ];
  if (q) conditions.push({ title: { [Op.iLike]: `%${escapeLike(q)}%` } });
  if (minRating) conditions.push(sqlWhere(literal(AVG_SQL), Op.gte, minRating));
  if (tag) {
    const tagRow = await Tag.findOne({ where: { slug: slugify(tag) } });
    const rows = tagRow ? await RecipeTag.findAll({ where: { tagId: tagRow.id }, raw: true }) : [];
    conditions.push({ id: { [Op.in]: rows.map((r) => (r as unknown as { recipeId: string }).recipeId) } });
  }
  const where = { [Op.and]: conditions };

  const order = {
    rating_desc: [[literal('"ratingAverage"'), 'DESC'], [literal('"ratingCount"'), 'DESC'], ['createdAt', 'DESC']],
    rating_asc: [[literal('"ratingAverage"'), 'ASC'], [literal('"ratingCount"'), 'DESC'], ['createdAt', 'DESC']],
    title_asc: [['title', 'ASC'], ['id', 'ASC']],
    title_desc: [['title', 'DESC'], ['id', 'ASC']],
  }[sort] as Order;

  // Page of recipes (no joins, so LIMIT/OFFSET and the rating sort stay exact) ...
  const [rows, total] = await Promise.all([
    Recipe.findAll({ attributes: ratingAttributes, where, order, limit, offset: (page - 1) * limit }),
    Recipe.count({ where }),
  ]);

  // ... then authors and tags for just that page.
  const ids = rows.map((r) => r.id);
  const related = ids.length
    ? await Recipe.findAll({ where: { id: { [Op.in]: ids } }, include: [authorInclude, tagsInclude], attributes: ['id'] })
    : [];
  const relatedById = new Map(related.map((r) => [r.id, r.toJSON() as unknown as { author: unknown; tags: unknown }]));
  const state = await viewerState(user, ids);

  const data = rows.map((row) => {
    const rel = relatedById.get(row.id);
    return { ...communityView(row, state), author: rel?.author ?? null, tags: rel?.tags ?? [] };
  });
  return { data, total };
}

export async function getCommunityRecipe(user: User, recipeId: string) {
  const recipe = await Recipe.findByPk(recipeId, {
    attributes: ratingAttributes,
    include: [
      authorInclude,
      tagsInclude,
      { model: Ingredient, as: 'ingredients' },
      { model: RecipeStep, as: 'steps' },
    ],
    order: [
      [{ model: Ingredient, as: 'ingredients' }, 'position', 'ASC'],
      [{ model: RecipeStep, as: 'steps' }, 'position', 'ASC'],
    ],
  });
  if (!recipe || !recipe.isPublished) throw AppError.notFound('Recipe'); // do not reveal unpublished recipes
  return communityView(recipe, await viewerState(user, [recipe.id]));
}

// ---------- ratings ----------

export async function ratingSummary(recipeId: string, userId: string) {
  const [agg] = (await RecipeRating.findAll({
    where: { recipeId },
    attributes: [
      [fn('COALESCE', fn('AVG', col('value')), 0), 'avg'],
      [fn('COUNT', col('id')), 'count'],
    ],
    raw: true,
  })) as unknown as { avg: string | number; count: string | number }[];
  const mine = await RecipeRating.findOne({ where: { recipeId, userId } });
  return {
    ratingAverage: round1(Number(agg?.avg ?? 0)),
    ratingCount: Number(agg?.count ?? 0),
    myRating: mine?.value ?? null,
    myComment: mine?.comment ?? null,
  };
}

export async function rateRecipe(user: User, recipeId: string, input: RateInput) {
  const recipe = await Recipe.findByPk(recipeId, { attributes: ['id', 'authorId', 'isPublished'] });
  if (!recipe || !recipe.isPublished) throw AppError.notFound('Recipe');
  if (recipe.authorId === user.id) {
    throw AppError.forbidden('You cannot rate your own recipe', 'CANNOT_RATE_OWN_RECIPE');
  }

  const values = { value: input.value, comment: input.comment ?? null };
  const existing = await RecipeRating.findOne({ where: { recipeId, userId: user.id } });
  if (existing) {
    await existing.update(values);
  } else {
    try {
      await RecipeRating.create({ recipeId, userId: user.id, ...values });
    } catch (err) {
      if (!(err instanceof UniqueConstraintError)) throw err;
      // A parallel request created the rating first: update it instead.
      await RecipeRating.update(values, { where: { recipeId, userId: user.id } });
    }
  }
  return ratingSummary(recipeId, user.id);
}

export async function removeRating(user: User, recipeId: string) {
  await RecipeRating.destroy({ where: { recipeId, userId: user.id } });
  return ratingSummary(recipeId, user.id);
}

// ---------- "Додати до моїх рецептів" ----------

/** Gives the copy its own file so deleting the original's photo (or recipe) never breaks it. */
async function duplicateUpload(url: string | null): Promise<string | null> {
  if (!url || !url.startsWith('/uploads/')) return null;
  const base = path.resolve(env.UPLOAD_DIR);
  const source = path.resolve(base, url.replace('/uploads/', ''));
  if (!source.startsWith(base + path.sep)) return null;
  const target = path.join(path.dirname(source), `${randomUUID()}${path.extname(source)}`);
  try {
    await fs.copyFile(source, target);
  } catch {
    return null; // the original file is gone: the copy simply has no photo
  }
  return `/uploads/${path.relative(base, target).split(path.sep).join('/')}`;
}

export async function copyToMine(user: User, recipeId: string): Promise<{ recipeId: string; created: boolean }> {
  assertCanAddToOwn(user);
  const source = await Recipe.findByPk(recipeId, {
    include: [
      tagsInclude,
      { model: Ingredient, as: 'ingredients' },
      { model: RecipeStep, as: 'steps' },
    ],
  });
  if (!source || !source.isPublished) throw AppError.notFound('Recipe');
  if (source.authorId === user.id) throw AppError.badRequest('This recipe is already yours');

  const existing = await RecipeCopy.findOne({ where: { userId: user.id, sourceRecipeId: recipeId } });
  if (existing) return { recipeId: existing.copyRecipeId as string, created: false };

  const photoUrl = await duplicateUpload(source.photoUrl);
  try {
    const id = await sequelize.transaction(async (transaction) => {
      const copy = await Recipe.create(
        {
          authorId: user.id,
          title: source.title,
          description: source.description,
          photoUrl,
          prepTimeMinutes: source.prepTimeMinutes,
          restTimeMinutes: source.restTimeMinutes,
          temperatureCelsius: source.temperatureCelsius,
          servings: source.servings,
          servingsUnit: source.servingsUnit,
          storageMode: 'cloud',
          isPublished: false, // the copy is private; publishing is the owner's own decision
        },
        { transaction },
      );
      await Ingredient.bulkCreate(
        (source.ingredients ?? []).map((i) => ({
          recipeId: copy.id,
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          category: i.category,
          position: i.position,
        })),
        { transaction },
      );
      await RecipeStep.bulkCreate(
        (source.steps ?? []).map((s) => ({
          recipeId: copy.id,
          title: s.title,
          instruction: s.instruction,
          position: s.position,
        })),
        { transaction },
      );
      const tagIds = (source.tags ?? []).map((t) => t.id);
      if (tagIds.length) {
        await RecipeTag.bulkCreate(
          tagIds.map((tagId) => ({ recipeId: copy.id, tagId })),
          { transaction },
        );
      }
      await RecipeCopy.create({ userId: user.id, sourceRecipeId: source.id, copyRecipeId: copy.id }, { transaction });
      return copy.id;
    });
    return { recipeId: id, created: true };
  } catch (err) {
    await removeUploadedFile(photoUrl);
    if (err instanceof UniqueConstraintError) {
      // Two "add" clicks raced: report the copy that won.
      const winner = await RecipeCopy.findOne({ where: { userId: user.id, sourceRecipeId: recipeId } });
      if (winner) return { recipeId: winner.copyRecipeId as string, created: false };
    }
    throw err;
  }
}
