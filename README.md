# Brand Discovery Console

Internal tool for discovering Meta/Facebook brands by searching **AdSpy** ads,
extracting Meta page IDs, enriching them via **ScrapeCreators**, and letting
operators organize, filter, audit, blacklist, and refetch brand records.

## Stack

- Next.js 15 (App Router, Server Actions, RSC)
- TypeScript (strict, `noUncheckedIndexedAccess`)
- PostgreSQL (Neon-compatible) + Drizzle ORM
- Better Auth (email/password, single seeded admin)
- pg-boss for queue persistence + Vercel Cron for bounded processing
- shadcn/ui + Tailwind + lucide-react
- TanStack Table for data tables; nuqs for URL-backed filters
- Vitest + Playwright + ESLint + Prettier + Husky + lint-staged
- GitHub Actions CI
- **Bun** as the package manager + TS runner

## Setup

```bash
bun install
cp .env.example .env.local       # then edit values
bun run db:generate              # create migration from schema
bun run db:migrate               # apply to your Neon/local DB
bun run db:seed                  # create seed admin
bun run dev
```

Visit <http://localhost:3000> and sign in with the seeded admin.

> **Why bun?** Native TS execution, fast installs, and automatic `.env`
> loading for scripts. Node 20+ is still required because some tooling
> (Next.js plugins, drizzle-kit) shells out to `node`.

## Running the queue locally

The cron route processes jobs in bounded batches:

```bash
# trigger manually
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/process-queue
```

A standalone worker is also available for long-running local processing:

```bash
bun run queue:work
```

## Required env vars

See [.env.example](./.env.example). Required to boot: `DATABASE_URL`,
`BETTER_AUTH_SECRET`, `CRON_SECRET`. Required to run a search:
`ADSPY_USERNAME`, `ADSPY_PASSWORD`, `SCRAPECREATORS_API_KEY`. Submitting
a search without these credentials fails the job with
`external.auth.not_configured` and a note naming the missing variables.

## Deploying to Vercel

1. Push to GitHub, import in Vercel.
2. Add a Neon Postgres database. Set `DATABASE_URL` (pooled) and
   `DATABASE_URL_UNPOOLED` (direct) in Vercel project env.
3. Add the remaining env vars from `.env.example`.
4. Set the build command to `bun run db:migrate && bun run build` (or run
   migrations via a release task — see `docs/deployment.md`). Vercel
   auto-detects `bun` from the `packageManager` field in `package.json`.
5. The `vercel.json` cron triggers `/api/cron/process-queue` every two minutes.

## Documentation

- [docs/architecture.md](./docs/architecture.md)
- [docs/queue.md](./docs/queue.md)
- [docs/deployment.md](./docs/deployment.md)
- [docs/integrations/adspy.md](./docs/integrations/adspy.md)
- [docs/integrations/scrapecreators.md](./docs/integrations/scrapecreators.md)
- [docs/future-roadmap.md](./docs/future-roadmap.md)

## Scripts

| Script               | Purpose                                  |
| -------------------- | ---------------------------------------- |
| `bun run dev`        | Local dev server                         |
| `bun run check`      | format + lint + typecheck + test + build |
| `bun run db:migrate` | Apply Drizzle migrations                 |
| `bun run db:seed`    | Idempotent seed admin                    |
| `bun run queue:work` | Standalone bounded worker loop           |
| `bun run test`       | Vitest unit tests                        |
| `bun run test:e2e`   | Playwright smoke tests                   |
