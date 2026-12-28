-- A recipe added from the community stays marked as a copy (and therefore unpublishable) even after the
-- original is deleted: recipe_copies.sourceRecipeId becomes nullable with ON DELETE SET NULL.
ALTER TABLE recipe_copies ALTER COLUMN "sourceRecipeId" DROP NOT NULL;

DO $$
DECLARE fk text;
BEGIN
  FOR fk IN
    SELECT c.conname FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = 'recipe_copies'::regclass AND c.contype = 'f' AND a.attname = 'sourceRecipeId'
  LOOP
    EXECUTE format('ALTER TABLE recipe_copies DROP CONSTRAINT %I', fk);
  END LOOP;
END $$;

ALTER TABLE recipe_copies
  ADD CONSTRAINT "recipe_copies_sourceRecipeId_fkey"
  FOREIGN KEY ("sourceRecipeId") REFERENCES recipes (id) ON DELETE SET NULL ON UPDATE CASCADE;
