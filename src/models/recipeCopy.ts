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

/**
 * Remembers which community recipe a user already added to their own recipes
 * ("Додано ✓"). The row goes with the copy or its owner. When the original is deleted only `sourceRecipeId` becomes NULL, so the
 * copy stays marked as a copy and cannot be published.
 */
export class RecipeCopy extends Model<InferAttributes<RecipeCopy>, InferCreationAttributes<RecipeCopy>> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User['id']>;
  /** `null` once the original recipe was deleted: the row is kept, so the copy remains marked as a copy. */
  declare sourceRecipeId: ForeignKey<Recipe['id']> | null;
  declare copyRecipeId: ForeignKey<Recipe['id']>;
  declare createdAt: CreationOptional<Date>;

  declare source?: NonAttribute<Recipe>;
  declare copy?: NonAttribute<Recipe>;
}

RecipeCopy.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    sourceRecipeId: { type: DataTypes.UUID, allowNull: true },
    copyRecipeId: { type: DataTypes.UUID, allowNull: false },
    createdAt: DataTypes.DATE,
  },
  {
    sequelize,
    tableName: 'recipe_copies',
    updatedAt: false,
    indexes: [{ unique: true, fields: ['userId', 'sourceRecipeId'] }],
  },
);
