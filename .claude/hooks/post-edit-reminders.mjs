#!/usr/bin/env node
/**
 * Hook: after Edit/Write/MultiEdit, surface contextual reminders based on
 * which file was touched. Output is added to the conversation as a system
 * note; we never block.
 */
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const path = input?.tool_input?.file_path ?? "";

const reminders = [];

if (/\bdb[\\/]schema[\\/]/.test(path)) {
  reminders.push(
    "Schema changed. Run `bun run db:generate` and commit the `drizzle/` migration in this PR.",
  );
}
if (/\blib[\\/]sources[\\/]/.test(path)) {
  reminders.push(
    "External adapter changed. Update fixtures + run `bun run test tests/unit/adspy* tests/unit/scrapecreators*`.",
  );
}
if (/\blib[\\/]queue[\\/]/.test(path)) {
  reminders.push("Queue code changed. Re-read docs/queue.md before extending behavior.");
}
if (/\bcomponents[\\/]tables[\\/]/.test(path)) {
  reminders.push("Table component changed. Verify TanStack-Table column ids didn't drift.");
}
if (/\blib[\\/]auth[\\/]/.test(path)) {
  reminders.push("Auth code changed. Re-read docs/architecture.md §Auth before merging.");
}
if (/\.env(\.|$)/.test(path) && !/\.env\.example$/.test(path)) {
  reminders.push("BLOCK: do not commit .env files. Use .env.example for placeholders.");
}

if (reminders.length === 0) process.exit(0);

console.log(JSON.stringify({ systemMessage: reminders.join("\n") }));
