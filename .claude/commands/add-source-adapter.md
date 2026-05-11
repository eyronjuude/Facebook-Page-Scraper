---
description: Scaffold a new brand discovery source adapter.
---

Given a new provider name `${1:provider}`, create:

1. `lib/sources/${1:provider}/types.ts` — zod schemas for raw request/response.
2. `lib/sources/${1:provider}/client.ts` — HTTP wrapper using
   `fetchWithRetry`, env-driven config. **No mock-mode branch** — if
   credentials are missing, throw `ExternalAuthError` so the queue handler
   marks the job failed cleanly.
3. `lib/sources/${1:provider}/normalize.ts` — convert raw → `DiscoveredBrand`.
4. `lib/sources/${1:provider}/source.ts` — implement `DiscoverySource`.
   Accept an injectable client via the factory's options
   (`createXSource({ client?: XClient })`).
5. `tests/fixtures/${1:provider}-*.json` — static JSON fixtures mirroring
   real responses. Must NOT be imported from any runtime module.
6. `tests/unit/${1:provider}-normalize.test.ts` — load the JSON fixture
   and feed it to the real normalizer.
7. `tests/unit/${1:provider}-di.test.ts` — verify the source factory
   passes the right args to a stub client.
8. `tests/unit/${1:provider}-missing-credentials.test.ts` — assert
   `ExternalAuthError` when env vars are unset.
9. `docs/integrations/${1:provider}.md` — auth, endpoints, known unknowns.

Do **not** change `brands` schema. The model is already source-neutral via
`(source, meta_page_id)`. Wire the new source into queue handlers only
after the user explicitly requests it.
