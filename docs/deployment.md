# Deployment

## Vercel + Neon

1. **Neon**: create a project + database. Copy both the pooled and direct
   connection strings. Use the pooled URL for `DATABASE_URL` and the direct
   URL for `DATABASE_URL_UNPOOLED` (Drizzle migrations + pg-boss bookkeeping).
2. **Vercel**: import the GitHub repo. Set all env vars from `.env.example`.
   Vercel detects `bun` from `packageManager` in `package.json` and uses it
   for install + build automatically.
3. **Build command**: `bun run db:migrate && bun run build`. Migrations are
   idempotent.
4. **Cron**: `vercel.json` schedules `/api/cron/process-queue` every 2 min,
   authorized via `CRON_SECRET`.

## First-time setup

```
bun run db:migrate
bun run db:seed
```

The seed script reads `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` /
`SEED_USER_NAME` and provisions a single admin. Safe to re-run.

## Rotating CRON_SECRET

Update the env var in Vercel, redeploy. The cron route accepts only the
current value, so previous Bearer tokens are invalidated immediately.

## Switching to a dedicated worker

When throughput needs grow:

1. Deploy a small Node/Bun service (Render, Railway, Fly) running
   `bun run queue:work`.
2. Set `QUEUE_PROCESS_MAX_JOBS` higher there (or remove the bound by
   editing `processor.ts`).
3. Disable the Vercel cron (or keep it as a backstop).

Business logic stays in `lib/queue/handlers.ts` — no rewrites.
