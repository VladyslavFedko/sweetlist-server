import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database';
import { User } from './user';
import { Recipe } from './recipe';
import { Ingredient } from './ingredient';
import { RecipeStep } from './recipeStep';
import { Tag } from './tag';
import { RecipeShare } from './recipeShare';
import { RecipeRating } from './recipeRating';
import { RecipeCopy } from './recipeCopy';
import { ShoppingItem, ShoppingList, ShoppingListRecipe } from './shoppingList';

/** Join table for Recipe <-> Tag (many-to-many). */
export const RecipeTag = sequelize.define(
  'RecipeTag',
  {
    recipeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
    tagId: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
  },
  { tableName: 'recipe_tags', timestamps: false },
);

// Author -> recipes
// Recipes outlive their author: deleting a user sets authorId to NULL instead of deleting the recipes.
User.hasMany(Recipe, { foreignKey: 'authorId', as: 'recipes', onDelete: 'SET NULL' });
Recipe.belongsTo(User, { foreignKey: 'authorId', onDelete: 'SET NULL', as: 'author' });

// Recipe content
Recipe.hasMany(Ingredient, { foreignKey: 'recipeId', as: 'ingredients', onDelete: 'CASCADE' });
Ingredient.belongsTo(Recipe, { foreignKey: 'recipeId', onDelete: 'CASCADE', as: 'recipe' });
Recipe.hasMany(RecipeStep, { foreignKey: 'recipeId', as: 'steps', onDelete: 'CASCADE' });
RecipeStep.belongsTo(Recipe, { foreignKey: 'recipeId', onDelete: 'CASCADE', as: 'recipe' });

// Tags
Recipe.belongsToMany(Tag, { through: RecipeTag, foreignKey: 'recipeId', otherKey: 'tagId', as: 'tags' });
Tag.belongsToMany(Recipe, { through: RecipeTag, foreignKey: 'tagId', otherKey: 'recipeId', as: 'recipes' });

// Sharing
Recipe.hasMany(RecipeShare, { foreignKey: 'recipeId', as: 'shares', onDelete: 'CASCADE' });
RecipeShare.belongsTo(Recipe, { foreignKey: 'recipeId', onDelete: 'CASCADE', as: 'recipe' });
User.hasMany(RecipeShare, { foreignKey: 'sharedWithUserId', as: 'receivedShares', onDelete: 'CASCADE' });
RecipeShare.belongsTo(User, { foreignKey: 'sharedWithUserId', onDelete: 'CASCADE', as: 'sharedWith' });

// Community: ratings of published recipes
Recipe.hasMany(RecipeRating, { foreignKey: 'recipeId', as: 'ratings', onDelete: 'CASCADE' });
RecipeRating.belongsTo(Recipe, { foreignKey: 'recipeId', onDelete: 'CASCADE', as: 'recipe' });
User.hasMany(RecipeRating, { foreignKey: 'userId', as: 'ratings', onDelete: 'CASCADE' });
RecipeRating.belongsTo(User, { foreignKey: 'userId', onDelete: 'CASCADE', as: 'user' });

// Community: "Додати до моїх рецептів" (source recipe -> the user's own copy)
User.hasMany(RecipeCopy, { foreignKey: 'userId', as: 'recipeCopies', onDelete: 'CASCADE' });
RecipeCopy.belongsTo(Recipe, { foreignKey: 'sourceRecipeId', onDelete: 'SET NULL', as: 'source' });
RecipeCopy.belongsTo(Recipe, { foreignKey: 'copyRecipeId', onDelete: 'CASCADE', as: 'copy' });

// Shopping list
User.hasOne(ShoppingList, { foreignKey: 'userId', as: 'shoppingList', onDelete: 'CASCADE' });
ShoppingList.belongsTo(User, { foreignKey: 'userId', onDelete: 'CASCADE', as: 'user' });
ShoppingList.hasMany(ShoppingListRecipe, { foreignKey: 'shoppingListId', as: 'entries', onDelete: 'CASCADE' });
ShoppingListRecipe.belongsTo(ShoppingList, { foreignKey: 'shoppingListId', onDelete: 'CASCADE', as: 'shoppingList' });
ShoppingListRecipe.belongsTo(Recipe, { foreignKey: 'recipeId', onDelete: 'CASCADE', as: 'recipe' });
Recipe.hasMany(ShoppingListRecipe, { foreignKey: 'recipeId', as: 'listEntries', onDelete: 'CASCADE' });
ShoppingList.hasMany(ShoppingItem, { foreignKey: 'shoppingListId', as: 'items', onDelete: 'CASCADE' });
ShoppingItem.belongsTo(ShoppingList, { foreignKey: 'shoppingListId', onDelete: 'CASCADE', as: 'shoppingList' });

export {
  sequelize,
  User,
  Recipe,
  Ingredient,
  RecipeStep,
  Tag,
  RecipeShare,
  RecipeRating,
  RecipeCopy,
  ShoppingList,
  ShoppingListRecipe,
  ShoppingItem,
};
