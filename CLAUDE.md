# Claude — Project Rules for brand-discovery-console

## What this project is

Internal tool for discovering Meta/Facebook brands via AdSpy + ScrapeCreators.
Read **`docs/architecture.md`** and **`docs/queue.md`** before touching auth,
queue, or schema code.

## Local TwinklingTreehouse context

If this machine has TwinklingTreehouse hooks/rules/skills under a sibling
`Projects/` namespace (typically `~/.claude/` or
`Projects/.twinklingtreehouse/`), prefer those over inventing defaults.
Apply only the parts that don't conflict with the rules below. If the
namespace is missing, fall back to the defaults in this file and add a TODO
note in your response.

## Hard rules

1. **Never expose secrets client-side.** Anything from `lib/config/env.ts`
   is server-only. Client components must not import `process.env.*` except
   `NEXT_PUBLIC_*`.
2. **Never call external APIs from client components.** All AdSpy /
   ScrapeCreators / DB calls go through `lib/sources/*` or
   `lib/services/*`, invoked from server actions, route handlers, or
   queue handlers.
3. **Source adapters own raw shape.** Never persist or read raw provider
   payloads outside `lib/sources/<provider>/*`. Business code consumes
   `DiscoveredBrand` / `BrandEnrichment` only.
4. **Schema changes need migrations.** After editing `db/schema/*`, run
   `bun run db:generate` and commit `drizzle/` in the same change.
5. **Server-only modules are `import "server-only"`.** Re-exports through
   a barrel must not re-export server-only code from a barrel a client
   imports.
6. **Tests track behavior changes.** Update / add Vitest tests when you
   change `lib/sources/*/normalize.ts`, `lib/services/*`, or
   `lib/queue/handlers.ts`.
7. **No future-roadmap code unless asked.** Items in
   `docs/future-roadmap.md` are explicitly out of MVP scope. Don't pre-build.
8. **Prefer small, typed modules.** Don't add backwards-compat shims, dead
   options, or imaginary edge cases.
9. **Ambiguous + risky → ask.** Anything touching auth, billing, or
   irreversible data loss: re-prompt the user with the specific question.
   Ordinary implementation details: pick a sensible default and proceed.

## Where things live

| Concern           | Path                                                                 |
| ----------------- | -------------------------------------------------------------------- |
| App routes (UI)   | `app/app/*`                                                          |
| Login             | `app/(auth)/login`                                                   |
| Cron worker       | `app/api/cron/process-queue/route.ts`                                |
| Server actions    | `server/actions/*`                                                   |
| Business services | `lib/services/*`                                                     |
| External adapters | `lib/sources/<provider>/{client,normalize,types,fixtures,source}.ts` |
| Queue             | `lib/queue/{boss,handlers,processor}.ts`                             |
| Schema            | `db/schema/*`                                                        |
| Validators        | `lib/validators/*`                                                   |
| UI primitives     | `components/ui/*`                                                    |

## Before you commit

Run `bun run check`. If a hook blocks you, fix the underlying issue — never
bypass with `--no-verify`.

## When unsure

- Read the doc under `docs/` that matches the area.
- Inspect existing patterns in neighboring files; match them.
- For provider behavior questions, the truth source is `docs/integrations/*`
  and the OpenAPI links inside it.
