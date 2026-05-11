---
description: Add a column end-to-end: schema → migration → data access → UI → tests.
---

When adding `${1:column}` to `${2:table}`:

1. Edit `db/schema/${2:table}.ts` — add the column with a sensible default
   or nullable.
2. Run `bun run db:generate` and commit the new migration.
3. Update `lib/services/<table>-service.ts` reads/writes if the column has
   real meaning (otherwise rely on `$inferSelect`).
4. Update the table component under `components/tables/` and any filter
   under `components/views/` if the column needs UI.
5. Add a unit test covering filter / sort / display behavior.
6. Update `docs/architecture.md` if the column changes the data model.
