/**
 * Idempotent admin seeder. Reads SEED_USER_* env vars and creates (or skips)
 * a single admin user. Safe to re-run.
 */
// Bun auto-loads .env, so no explicit dotenv import is needed.
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

async function main() {
  const email = process.env.SEED_USER_EMAIL;
  const password = process.env.SEED_USER_PASSWORD;
  const name = process.env.SEED_USER_NAME ?? "Admin";

  if (!email || !password) {
     
    console.error("SEED_USER_EMAIL and SEED_USER_PASSWORD must be set.");
    process.exit(1);
  }

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing[0]) {
    // eslint-disable-next-line no-console
    console.log(`[seed] User already exists: ${email}`);
  } else {
    const res = await auth.api.signUpEmail({
      body: { email, password, name },
    });
    // eslint-disable-next-line no-console
    console.log(`[seed] Created user: ${email} (id=${res.user?.id ?? "?"})`);
  }

  // Promote to admin regardless of who created the row.
  await db
    .update(users)
    .set({ role: "admin", updatedAt: sql`now()` })
    .where(eq(users.email, email));
  // eslint-disable-next-line no-console
  console.log(`[seed] Promoted ${email} to admin.`);

  process.exit(0);
}

main().catch((err) => {
   
  console.error("[seed] failed:", err);
  process.exit(1);
});
