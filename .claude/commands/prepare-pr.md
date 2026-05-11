---
description: Run checks and summarize a branch's changes for PR review.
---

1. Run `bun run check`. If anything fails, stop and surface the failure.
2. Run `git diff main...HEAD` and summarize:
   - What changed (grouped by area: schema, sources, queue, UI, docs).
   - Why (drawn from commit messages and the user's recent prompts).
   - Risks (anything irreversible: migrations, blacklist behavior, auth).
   - Test plan as a markdown checklist.
3. Output a PR body in the format from `CONTRIBUTING.md`.
