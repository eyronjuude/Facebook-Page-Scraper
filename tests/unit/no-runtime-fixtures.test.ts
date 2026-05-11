import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Static guard: no runtime module under `lib/`, `app/`, `server/`, or
 * `components/` may import from `tests/fixtures/` — those files are
 * test-only data. Failing this test means a fixture leaked into the
 * production bundle graph; move it to `tests/fixtures/` and inject via
 * DI instead (see `tests/unit/sources-di.test.ts`).
 */
describe("Runtime code never imports test fixtures", () => {
  const REPO_ROOT = join(__dirname, "..", "..");
  const RUNTIME_DIRS = ["lib", "app", "server", "components", "db"];

  function walk(dir: string, files: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry);
      const s = statSync(p);
      if (s.isDirectory()) walk(p, files);
      else if (/\.(ts|tsx|mts|js|mjs)$/.test(entry)) files.push(p);
    }
    return files;
  }

  const BAD_IMPORT_RE =
    /(?:from\s+|import\s*\(\s*)["'](?:@\/)?tests\/fixtures[^"']*["']|require\(\s*["'](?:@\/)?tests\/fixtures[^"']*["']/;

  it("does not import from tests/fixtures anywhere under lib/, app/, server/, components/, db/", () => {
    const violations: string[] = [];
    for (const root of RUNTIME_DIRS) {
      const dir = join(REPO_ROOT, root);
      try {
        statSync(dir);
      } catch {
        continue; // dir might not exist in some configurations
      }
      for (const file of walk(dir)) {
        const text = readFileSync(file, "utf8");
        if (BAD_IMPORT_RE.test(text)) {
          violations.push(relative(REPO_ROOT, file));
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("does not contain EXTERNAL_API_MOCK_MODE in any runtime module", () => {
    const violations: string[] = [];
    for (const root of RUNTIME_DIRS) {
      const dir = join(REPO_ROOT, root);
      try {
        statSync(dir);
      } catch {
        continue;
      }
      for (const file of walk(dir)) {
        const text = readFileSync(file, "utf8");
        if (text.includes("EXTERNAL_API_MOCK_MODE")) {
          violations.push(relative(REPO_ROOT, file));
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
