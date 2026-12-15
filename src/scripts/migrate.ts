import fs from 'node:fs/promises';
import path from 'node:path';
import { sequelize } from '../config/database';
import '../models'; // registers every model so sync() knows all the tables

/**
 * Minimal SQL migration runner: applies every `migrations/*.sql` file once, in name order, each in its own
 * transaction, and remembers it in `schema_migrations`. Missing tables are created first, so `npm run db:migrate` is the only
 * database command needed (a fresh database included).
 */
async function main() {
  await sequelize.sync();
  await sequelize.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
  );
  const [rows] = await sequelize.query('SELECT name FROM schema_migrations');
  const applied = new Set((rows as { name: string }[]).map((r) => r.name));

  const dir = path.resolve('migrations');
  const names = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

  let count = 0;
  for (const name of names) {
    if (applied.has(name)) continue;
    const sql = await fs.readFile(path.join(dir, name), 'utf8');
    await sequelize.transaction(async (transaction) => {
      await sequelize.query(sql, { transaction });
      await sequelize.query('INSERT INTO schema_migrations (name) VALUES (:name)', { replacements: { name }, transaction });
    });
    console.log(`applied ${name}`);
    count++;
  }
  console.log(count ? `Done: ${count} migration(s) applied.` : 'Database is up to date.');
  await sequelize.close();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
