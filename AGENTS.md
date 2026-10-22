<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Repository remotes

- The canonical/main project repository is `https://github.com/wjdgkfla/ground-truth`.
- This local checkout's `origin` is expected to point to the canonical repository above.
- The teammate-facing repository is the separate repository `https://github.com/wjdgkfla/ground-truth-app`.
- When giving teammates a GitHub URL, give them `ground-truth-app`; do not give them the canonical `ground-truth` repository URL unless the user explicitly requests it.
- Before any push, verify the configured remote and clearly identify which repository will receive the push. Never push or change remotes without the user's explicit authorization.
