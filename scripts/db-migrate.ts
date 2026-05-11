/**
 * Apply Drizzle migrations against the configured DATABASE_URL.
 * Used in CI, local dev (`bun run db:migrate`), and Vercel build hooks.
 * Bun auto-loads .env, so no explicit dotenv import is needed.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);

  // eslint-disable-next-line no-console
  console.log("Applying migrations from ./drizzle ...");
  await migrate(db, { migrationsFolder: "./drizzle" });
  // eslint-disable-next-line no-console
  console.log("Migrations complete.");
  await pool.end();
}

main().catch((err) => {
   
  console.error(err);
  process.exit(1);
});
