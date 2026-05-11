# Architecture

## Layering

```
app/                Next.js routes (RSC pages + route handlers)
components/         UI components (client-only)
server/actions/     "use server" mutations (validated with zod)
lib/services/       Business logic, transactional DB access
lib/db/             Drizzle client (server-only)
lib/sources/        External adapters (AdSpy, ScrapeCreators)
lib/queue/          pg-boss wrapper + bounded processor + handlers
lib/auth/           Better Auth server + client
db/schema/          Drizzle table definitions
drizzle/            Generated migrations
```

Rule: **no direct DB calls from components or actions.** Components call
server actions; actions call `lib/services/*`; services own the DB.

## Source-neutral brand model

`db/schema/brands.ts` is keyed by `(source, metaPageId)`. The `lib/sources/*`
adapters map raw provider responses to the source-neutral
`DiscoveredBrand` / `BrandEnrichment` interfaces in
[`lib/sources/types.ts`](../lib/sources/types.ts). Adding a future source
(e.g. PiPiAds) means implementing the same interface — business logic
(brand-service, search-service, queue handlers) never changes.

Raw payloads are kept in `brands.rawSourceSnapshot` and
`brands.rawEnrichmentSnapshot` for auditing, never trusted at read time.

## Auth

- Better Auth (email/password). Sign-ups are disabled — `scripts/seed.ts` is
  the only way to provision users for MVP.
- Edge middleware does a cheap cookie check before any RSC runs; the full
  session is re-validated in server components and actions via `getSession()`.
- Role lives on the user row (`admin` / `user`). Only admins exist today;
  multi-user + role enforcement is in the future-roadmap.

## Auditing

`writeAudit()` records every destructive action: folder/brand deletes,
blacklist add/remove, SimilarWeb edits, refetches, search submissions.
`audit_log` is append-only.

## Search history

Search history is immutable from the UI. `search_jobs` rows are written
by `submitSearch` and updated only by queue handlers. `search_job_events`
is append-only.

## Error handling

External adapters map provider HTTP errors to one of `ExternalAuthError`,
`ExternalRateLimitError`, `ExternalValidationError`, or
`ExternalServiceError`. Queue handlers persist `errorCode` and a sanitized
`errorMessage`; `describeError()` strips internal context before user output.
