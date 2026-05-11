# Contributing

## Workflow

1. Branch from `main`.
2. Make your change.
3. Run `bun run check` locally.
4. Open a PR — CI runs the same checks.

## Commit messages

We follow Conventional Commits:

```
feat: add brand bulk-delete action
fix(queue): retry adspy auth once before failing the job
docs: expand queue.md with retry-policy section
```

Types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`.

## Pre-commit

Husky runs `lint-staged` (via `bunx`) on staged files (Prettier + ESLint
`--fix`). Full typecheck and tests run in CI so the hook stays fast.

## Schema changes

Any change to `db/schema/*` must come with a generated migration:

```bash
bun run db:generate
git add drizzle/
```

CI will warn if the migrations folder is stale.

## External integrations

- All AdSpy / ScrapeCreators traffic goes through the source adapters in
  `lib/sources/*`. Raw API shape stays inside `types.ts`; normalize to the
  canonical `DiscoveredBrand` / `BrandEnrichment` in `normalize.ts`.
- Add a fixture in `fixtures.ts` whenever you add a new field to either
  source — tests run with `EXTERNAL_API_MOCK_MODE=true`.

## Touching auth, queue, or schema

Read [`docs/architecture.md`](./docs/architecture.md) and
[`docs/queue.md`](./docs/queue.md) first.
