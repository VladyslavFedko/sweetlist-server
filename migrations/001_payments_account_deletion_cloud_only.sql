-- Run with `npm run db:migrate` (applied once, tracked in the schema_migrations table).
-- Written to be re-runnable: every statement checks before it changes anything.

-- 1) Premium via Stripe: subscription columns on users
ALTER TABLE users ADD COLUMN IF NOT EXISTS "stripeCustomerId" VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS "stripeSubscriptionId" VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS "premiumCancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS users_stripe_customer_id_key ON users ("stripeCustomerId") WHERE "stripeCustomerId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_stripe_subscription_id_idx ON users ("stripeSubscriptionId");

-- 2) Deleting an account keeps the recipes: authorId becomes nullable and its FK is ON DELETE SET NULL
ALTER TABLE recipes ALTER COLUMN "authorId" DROP NOT NULL;
DO $$
DECLARE fk text;
BEGIN
  FOR fk IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'recipes'::regclass AND contype = 'f' AND confrelid = 'users'::regclass
  LOOP
    EXECUTE format('ALTER TABLE recipes DROP CONSTRAINT %I', fk);
  END LOOP;
END $$;
ALTER TABLE recipes
  ADD CONSTRAINT "recipes_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE;

-- 3) Cloud-only recipes: the legacy "local" storage mode no longer exists in the app
UPDATE recipes SET "storageMode" = 'cloud' WHERE "storageMode" = 'local';
