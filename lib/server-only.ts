/**
 * Local replacement for the `server-only` npm package.
 *
 * The npm package's whole job is to `throw` at module-eval time so that
 * Next.js's bundler catches client-component imports of server code at
 * BUILD time. That's a great Next.js-only protection, but the throw also
 * fires when a Bun CLI script (`db:seed`, `queue:work`) loads the same
 * module — because those scripts go through Bun's resolver, not Next's
 * bundler.
 *
 * This file replaces `import "server-only"` everywhere in the codebase
 * with a runtime guard that only throws on the client. We lose Next.js's
 * static build-time enforcement, but we gain a working CLI surface.
 * The tradeoff is acceptable because:
 *   - "use server" / "use client" directives still segment server actions.
 *   - Server components and route handlers never have `window` defined,
 *     so the guard is silent in the cases we want.
 *   - Client bundles will trip the guard at runtime if they ever import
 *     one of these modules — a regression test, not silent breakage.
 */
// Skip the guard in:
//   - Node/Bun server runtimes (window undefined) — the normal happy path
//   - Test runners (jsdom defines `window` but sets NODE_ENV=test) — see tests/setup.ts
// Real client bundles match neither and trigger the throw.
const isTestEnv = typeof process !== "undefined" && process.env && process.env.NODE_ENV === "test";

if (typeof window !== "undefined" && !isTestEnv) {
  throw new Error("This module is server-only and was imported from a Client Component module.");
}

export {};
