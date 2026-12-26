-- Optional cooking temperature in °C (NULL = not specified, so existing recipes stay valid as they are).
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS "temperatureCelsius" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recipes_temperature_celsius_range') THEN
    ALTER TABLE recipes
      ADD CONSTRAINT recipes_temperature_celsius_range
      CHECK ("temperatureCelsius" IS NULL OR ("temperatureCelsius" >= 0 AND "temperatureCelsius" <= 500));
  END IF;
END $$;
