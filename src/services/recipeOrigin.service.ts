import { RecipeCopy } from '../models';

/**
 * True when the recipe was created by "Додати до моїх рецептів". The link row survives the deletion of the
 * original recipe (its `sourceRecipeId` just becomes NULL), so a copy stays a copy.
 */
export async function isCommunityCopy(recipeId: string): Promise<boolean> {
  return (await RecipeCopy.count({ where: { copyRecipeId: recipeId } })) > 0;
}
