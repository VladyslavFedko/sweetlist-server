import { Op } from 'sequelize';
import { Recipe, RecipeShare, User } from '../models';
import { removeUploadedFile } from '../utils/helpers';

export interface BulkDeleteResult {
  scope: 'mine' | 'received';
  requested: number;
  /** Recipes actually deleted (`mine`) or removed from the user's received list (`received`). */
  affected: number;
}

/**
 * `mine`: deletes the user's own recipes (ingredients, steps, tags, shares, ratings and shopping-list entries
 * go with them through ON DELETE CASCADE). Ids that are not the user's own are ignored, never deleted.
 * `received`: only removes the share, so the author's recipe stays untouched.
 */
export async function bulkDeleteRecipes(user: User, scope: 'mine' | 'received', ids: string[]): Promise<BulkDeleteResult> {
  const unique = [...new Set(ids)];

  if (scope === 'received') {
    const affected = await RecipeShare.destroy({
      where: { sharedWithUserId: user.id, recipeId: { [Op.in]: unique } },
    });
    return { scope, requested: unique.length, affected };
  }

  const own = await Recipe.findAll({
    where: { id: { [Op.in]: unique }, authorId: user.id },
    attributes: ['id', 'photoUrl'],
  });
  if (own.length) await Recipe.destroy({ where: { id: { [Op.in]: own.map((r) => r.id) } } });
  await Promise.all(own.map((r) => removeUploadedFile(r.photoUrl)));
  return { scope, requested: unique.length, affected: own.length };
}
