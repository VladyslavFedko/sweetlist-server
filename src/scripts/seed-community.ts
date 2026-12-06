import bcrypt from 'bcryptjs';
import { Ingredient, Recipe, RecipeRating, RecipeStep, RecipeTag, Tag, User, sequelize } from '../models';
import type { IngredientCategory, IngredientUnit } from '../models/ingredient';
import type { ServingsUnit } from '../models/recipe';

/**
 * Optional demo data for the Community page: other authors' published recipes with ratings.
 * Run `npm run db:seed` first, then `npm run db:seed:community`, and sign in as olena@example.com (Premium).
 */

type Ing = [name: string, quantity: number, unit: IngredientUnit, category: IngredientCategory];
interface Seed {
  author: 'maria' | 'ivan' | 'sofia';
  title: string;
  description: string;
  prep: number;
  rest?: number;
  servings: number;
  servingsUnit?: ServingsUnit;
  tags: string[];
  ingredients: Ing[];
  steps: [title: string, instruction: string][];
  /** One star value per demo rater; the average and the count come from these. */
  ratings: number[];
}

const AUTHORS = {
  maria: { email: 'maria@example.com', username: 'maria', name: 'Марія Бондар' },
  ivan: { email: 'ivan@example.com', username: 'ivan', name: 'Іван Мельник' },
  sofia: { email: 'sofia@example.com', username: 'sofia', name: 'Софія Лисенко' },
} as const;

const RECIPES: Seed[] = [
  {
    author: 'maria',
    title: 'Тірамісу',
    description: 'Класичне італійське тірамісу з маскарпоне та кавою.',
    prep: 45,
    rest: 360,
    servings: 8,
    tags: ['Десерти', 'Італійська кухня'],
    ingredients: [
      ['Маскарпоне', 500, 'g', 'dairy'],
      ['Яєчні жовтки', 5, 'pcs', 'eggs'],
      ['Цукрова пудра', 100, 'g', 'dry'],
      ['Савоярді', 250, 'g', 'dry'],
      ['Кава еспресо', 300, 'ml', 'other'],
    ],
    steps: [
      ['Приготуйте крем', 'Збийте жовтки з пудрою, додайте маскарпоне та збийте до однорідності.'],
      ['Зберіть десерт', 'Швидко вмочіть савоярді в каву, викладіть шарами з кремом.'],
      ['Охолодіть', 'Залиште в холодильнику щонайменше на 6 годин, перед подачею посипте какао.'],
    ],
    ratings: [5, 5, 5, 5, 5, 4, 5, 5],
  },
  {
    author: 'maria',
    title: 'Макаронс',
    description: 'Мигдальні тістечка з ніжною начинкою.',
    prep: 80,
    servings: 24,
    servingsUnit: 'pieces',
    tags: ['Тістечка'],
    ingredients: [
      ['Мигдальне борошно', 150, 'g', 'dry'],
      ['Цукрова пудра', 150, 'g', 'dry'],
      ['Яєчні білки', 110, 'g', 'eggs'],
      ['Білий шоколад', 150, 'g', 'other'],
      ['Вершки 33%', 100, 'ml', 'dairy'],
    ],
    steps: [
      ['Підготуйте суміш', 'Просійте мигдальне борошно з пудрою.'],
      ['Зваріть меренгу', 'Збийте білки з цукром до стійких піків і змішайте з сухою сумішшю.'],
      ['Випечіть і наповніть', 'Випікайте корпуси, а після охолодження склейте ганашем.'],
    ],
    ratings: [5, 5, 4, 5, 4, 5, 5],
  },
  {
    author: 'ivan',
    title: 'Еклери з ванільним кремом',
    description: 'Заварне тісто та шовковистий ванільний крем.',
    prep: 90,
    servings: 12,
    servingsUnit: 'pieces',
    tags: ['Тістечка', 'Класика'],
    ingredients: [
      ['Борошно', 150, 'g', 'dry'],
      ['Вершкове масло', 100, 'g', 'dairy'],
      ['Яйця', 4, 'pcs', 'eggs'],
      ['Молоко', 500, 'ml', 'dairy'],
      ['Ванільний цукор', 10, 'g', 'dry'],
    ],
    steps: [
      ['Заваріть тісто', 'Закип’ятіть воду з маслом, всипте борошно та вимішуйте, поки тісто не відстане від стінок.'],
      ['Випечіть', 'Видавіть еклери та випікайте при 190 °C близько 30 хвилин.'],
      ['Наповніть кремом', 'Охолоджені еклери наповніть ванільним кремом.'],
    ],
    ratings: [4, 5, 4, 4, 5, 3],
  },
  {
    author: 'ivan',
    title: 'Панна котта з ягідним соусом',
    description: 'Легкий вершковий десерт.',
    prep: 25,
    rest: 240,
    servings: 6,
    tags: ['Десерти'],
    ingredients: [
      ['Вершки 33%', 500, 'ml', 'dairy'],
      ['Цукор', 80, 'g', 'dry'],
      ['Желатин', 10, 'g', 'dry'],
      ['Малина', 200, 'g', 'other'],
    ],
    steps: [
      ['Нагрійте вершки', 'Підігрійте вершки з цукром, додайте розчинений желатин.'],
      ['Розлийте', 'Розлийте по формах і охолоджуйте 4 години.'],
      ['Подайте', 'Прикрасьте малиновим соусом.'],
    ],
    ratings: [4, 4, 4, 3, 4],
  },
  {
    author: 'sofia',
    title: 'Сирники',
    description: 'Класичні домашні сирники.',
    prep: 30,
    servings: 4,
    tags: ['Сніданки'],
    ingredients: [
      ['Сир кисломолочний', 500, 'g', 'dairy'],
      ['Яйця', 2, 'pcs', 'eggs'],
      ['Борошно', 4, 'tbsp', 'dry'],
      ['Цукор', 3, 'tbsp', 'dry'],
    ],
    steps: [
      ['Замісіть масу', 'Змішайте сир з яйцями, цукром і борошном.'],
      ['Сформуйте та посмажте', 'Сформуйте сирники та смажте на середньому вогні до золотистої скоринки.'],
    ],
    ratings: [3, 3, 4, 3],
  },
];

async function main() {
  await sequelize.sync();
  const passwordHash = await bcrypt.hash('password123', 12);

  const authors = new Map<string, User>();
  for (const [key, a] of Object.entries(AUTHORS)) {
    const [user] = await User.unscoped().findOrCreate({ where: { email: a.email }, defaults: { ...a, passwordHash } });
    authors.set(key, user);
  }

  // Demo raters (they only exist to give the recipes an average and a count).
  const raters: User[] = [];
  for (let i = 1; i <= 8; i++) {
    const [rater] = await User.unscoped().findOrCreate({
      where: { email: `rater${i}@example.com` },
      defaults: { email: `rater${i}@example.com`, username: `rater${i}`, name: `Кондитер ${i}`, passwordHash },
    });
    raters.push(rater);
  }

  for (const seed of RECIPES) {
    const author = authors.get(seed.author)!;
    const existing = await Recipe.findOne({ where: { authorId: author.id, title: seed.title } });
    if (existing) continue;

    const recipe = await Recipe.create({
      authorId: author.id,
      title: seed.title,
      description: seed.description,
      prepTimeMinutes: seed.prep,
      restTimeMinutes: seed.rest ?? 0,
      servings: seed.servings,
      servingsUnit: seed.servingsUnit ?? 'portions',
      isPublished: true,
      publishedAt: new Date(),
    });
    await Ingredient.bulkCreate(
      seed.ingredients.map(([name, quantity, unit, category], position) => ({
        recipeId: recipe.id, name, quantity, unit, category, position,
      })),
    );
    await RecipeStep.bulkCreate(
      seed.steps.map(([title, instruction], position) => ({ recipeId: recipe.id, title, instruction, position })),
    );
    for (const name of seed.tags) {
      const slug = name.trim().toLowerCase();
      const [tag] = await Tag.findOrCreate({ where: { slug }, defaults: { name, slug } });
      await RecipeTag.findOrCreate({ where: { recipeId: recipe.id, tagId: tag.id } });
    }
    await RecipeRating.bulkCreate(
      seed.ratings.map((value, i) => ({ recipeId: recipe.id, userId: raters[i % raters.length]!.id, value })),
    );
  }

  console.log('Seeded community recipes. Sign in as olena@example.com / password123 (Premium) and open /community.');
  await sequelize.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
