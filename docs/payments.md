# Payments

Premium is a monthly subscription. There are two modes and the server picks one by itself:

| Mode | When | What you configure |
|---|---|---|
| **Test checkout** (built in) | `STRIPE_SECRET_KEY` is empty and `NODE_ENV` is not `production` | **Nothing.** |
| **Stripe** | `STRIPE_SECRET_KEY` is set | One variable (below) |

## Development: nothing to set up

Click "Оформити преміум": the app opens its own test checkout page, "Оплатити (тест)" grants 30 days of Premium and
returns to the normal success page. No Stripe account, webhook, CLI or price needed.

## Real payments (Stripe)

```env
STRIPE_SECRET_KEY=sk_test_...      # the only required value (use sk_live_... in production)
```

Optional:

```env
PREMIUM_PRICE=4.99                 # monthly price, default 4.99
PREMIUM_CURRENCY=usd               # default usd
STRIPE_WEBHOOK_SECRET=whsec_...    # only to learn about renewals / cancellations made on Stripe's side
STRIPE_PRICE_ID=price_...          # only to use a price from the Stripe dashboard instead of PREMIUM_PRICE
```

The monthly price is created in the checkout request itself, so nothing has to be created in the Stripe dashboard.
Premium is switched on when the user comes back from Stripe (the success page confirms the checkout session with the
server), so the webhook is **not needed** to start Premium. Add it for production so renewals and cancellations are tracked:
Stripe dashboard -> Developers -> Webhooks -> endpoint `https://<your-api>/api/webhooks/stripe`, events
`checkout.session.completed`, `customer.subscription.created`, `.updated`, `.deleted`.
Test card: `4242 4242 4242 4242`, any future date, any CVC.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/payments/create-checkout-session` | `{ data: { url } }`: Stripe page, or the test checkout page |
| POST | `/api/payments/sync-session` | confirms the Stripe `session_id` after the redirect |
| POST | `/api/payments/test-activate` | test checkout only (disabled in production / with a Stripe key) |
| POST | `/api/payments/cancel-subscription` | stop renewal; Premium stays until the paid period ends |
| POST | `/api/payments/resume-subscription` | undo the cancellation |
| POST | `/api/webhooks/stripe` | Stripe events (signature verified) |

## Database

```bash
npm install
npm run db:migrate     # the only command: creates missing tables, then applies migrations/*.sql once each
```

## Account deletion and bulk delete

`DELETE /api/users/me` `{ "password" }` cancels a Stripe subscription (if any) and deletes the account; recipes are kept
(`authorId` becomes NULL, shown as "Deleted user"). `POST /api/recipes/bulk-delete` `{ "scope": "mine" | "received", "ids": [...] }`
deletes own recipes, or only removes received ones from the list.
