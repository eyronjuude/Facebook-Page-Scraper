---
description: Generate and (optionally) apply Drizzle migrations safely.
---

1. Run `bun run db:generate` to create a migration from current schema diffs.
2. Inspect the generated SQL under `drizzle/`. Confirm:
   - No unintended table drops.
   - All new columns have either a default or are nullable.
   - Indexes/constraints are named consistently with existing ones.
3. If safe, run `bun run db:migrate` against the configured `DATABASE_URL`.
4. Commit the migration alongside the schema change in the same commit.
