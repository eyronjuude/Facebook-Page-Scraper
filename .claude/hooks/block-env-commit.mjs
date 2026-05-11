#!/usr/bin/env node
/**
 * Hook: refuse Bash invocations that would stage or commit a real .env file.
 * Allows `.env.example` and reads-only inspection commands.
 */
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const cmd = String(input?.tool_input?.command ?? "");

const RISKY =
  /\b(git\s+(add|commit)\b[^|;&]*\.env(?:\.local|\.production|\.development|\b))/i.test(cmd);

if (RISKY && !/\.env\.example/.test(cmd)) {
  console.error("Refused: attempting to stage/commit a .env file. Use .env.example for placeholders.");
  process.exit(2); // non-zero exit blocks the tool call
}

process.exit(0);
