# Community API

Published recipes of other pastry chefs: browse, rate (1–5 ★ + short comment) and add to your own recipes.
All routes need a signed-in user. Browsing, viewing and rating are open to **everyone**; only adding a recipe to your own
recipes (`POST …/copy`) needs **Premium** (otherwise `403 PREMIUM_REQUIRED`). Publishing your own recipes is Premium-only too
(existing recipe endpoints).
New tables (`recipe_ratings`, `recipe_copies`) are created by `npm run db:sync`; existing tables are not changed.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/community/recipes` | Page of published recipes by other authors |
| GET | `/api/community/recipes/:id` | One published recipe with ingredients, steps and rating info |
| PUT | `/api/community/recipes/:id/rating` | Rate or change your rating |
| DELETE | `/api/community/recipes/:id/rating` | Remove your rating |
| POST | `/api/community/recipes/:id/copy` | Add the recipe to your own recipes (Premium) |

## `GET /community/recipes`

Query: `q` (title contains), `tag`, `minRating` (1–5, "4★ і вище"), `sort`
(`rating_desc` default, `rating_asc`, `title_asc`, `title_desc`), `page`, `limit` (max 50, default 12).

Each item is a recipe summary plus:

```json
{
  "ratingAverage": 4.8,
  "ratingCount": 124,
  "myRating": 4,
  "myComment": "Дуже смачно",
  "addedRecipeId": null
}
```

`addedRecipeId` is the id of your copy if you already added the recipe ("Додано ✓"), otherwise `null`.
Response: `{ data: [...], meta: { page, limit, total, totalPages } }`.

## Rating

`PUT` body: `{ "value": 4, "comment": "optional, up to 300 characters" }`.
Answers `{ data: { ratingAverage, ratingCount, myRating, myComment } }` (the same shape for `DELETE`).
You cannot rate your own recipe (`403 CANNOT_RATE_OWN_RECIPE`); unpublished recipes answer `404`.

## Copy

`POST` makes a private copy (ingredients, steps, tags, own copy of the photo) owned by you.
`201 { data: { recipeId, created: true } }`, or `200 { ..., created: false }` if it was already added.
