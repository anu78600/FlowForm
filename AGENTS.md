<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Version log

Every committed change gets an entry at the top of `src/lib/changelog/releases.ts`, written in plain language for the owner, who reads it in the app at `/admin/version-log`.

- Number versions `0.<phase>.<step>` (Phase 3, step 2 is `0.3.2`) until the go-live, which is `1.0.0`.
- Set the same version with `npm version <version> --no-git-tag-version`, which updates `package.json` and the lockfile. The unit tests fail if they don't match the newest entry.
- After committing, tag the commit and push the tag with it: `git tag -a v<version> -m "FormFlow <version>: <title>"`, then `git push origin main v<version>`. Each version card links to the comparison with the previous tag.
- When a phase ends, point `upNext` at the next phase.
