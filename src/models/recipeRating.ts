import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
} from 'sequelize';
import { sequelize } from '../config/database';
import type { Recipe } from './recipe';
import type { User } from './user';

export const RATING_COMMENT_MAX = 300;

/** A pastry chef's 1–5 star rating (with an optional short comment) of a published recipe. One per user and recipe. */
export class RecipeRating extends Model<InferAttributes<RecipeRating>, InferCreationAttributes<RecipeRating>> {
  declare id: CreationOptional<string>;
  declare recipeId: ForeignKey<Recipe['id']>;
  declare userId: ForeignKey<User['id']>;
  declare value: number;
  declare comment: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare recipe?: NonAttribute<Recipe>;
  declare user?: NonAttribute<User>;
}

RecipeRating.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    recipeId: { type: DataTypes.UUID, allowNull: false },
    userId: { type: DataTypes.UUID, allowNull: false },
    value: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1, max: 5 } },
    comment: { type: DataTypes.STRING(RATING_COMMENT_MAX), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    tableName: 'recipe_ratings',
    indexes: [{ unique: true, fields: ['recipeId', 'userId'] }, { fields: ['recipeId'] }],
  },
);
