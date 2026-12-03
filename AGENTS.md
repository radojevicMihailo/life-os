<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project-specific commit permission

In this repository, Codex and Claude Code may create commits for work they complete. This permission overrides the global no-commits preference only for `/Users/mihailoradojevic/life-os`. Do not amend existing commits or commit unrelated user changes unless the user explicitly asks.

# Cost and significant infrastructure changes

- Obtain the user's explicit approval BEFORE applying any change that increases costs or significantly changes hosting, infrastructure, billing, or external service configuration. Authorization to fix code or deploy does not authorize these changes.
- Clearly warn the user in Serbian using UPPERCASE text, such as **TROŠAK SE POVEĆAVA** or **VAŽNA PROMENA INFRASTRUKTURE**, before asking for approval. Explain the proposed change, its consequences, and the price difference when known. Do not treat silence as approval.
- The user explicitly approved keeping the existing Fly Machine at 512 MB on 2026-10-14. That approval applies only to retaining this configuration, not to future changes.
