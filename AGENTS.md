# Twiggy Genie: rules for the coding agent

Read `docs/SPEC.md` and `docs/MODULES.md` before writing code. They are the source of truth. If the dataset README or the intents file contradicts it, the dataset wins: update the spec and say so.

## Stack
- Next.js (App Router) + TypeScript strict, one app, Node 22+, pnpm
- Neon Postgres, Drizzle ORM, `postgres` (postgres.js) driver with the pooled URL and `prepare: false`
- MCP: `@modelcontextprotocol/server` (v2) or `@modelcontextprotocol/sdk` + `zod`
- Agent: `ai`, `@ai-sdk/mcp`, `@ai-sdk/google`, `@ai-sdk/react`
- Auth: bcryptjs, `jose` session cookie, hashed bearer tokens
- Tests: vitest. UI: Tailwind
- Hosting: Vercel

## Architecture rules
1. All business logic lives in `src/server/services/*`. REST routes and MCP tools are thin wrappers over it.
2. Every guardrail is enforced in the service layer. A prompt instruction is never a guardrail.
3. `userId` comes only from the session or bearer token, never from tool arguments or request bodies.
4. Every cart, order and confirmation query filters by `user_id`.
5. Money is stored as integers in paise. Time-of-day logic uses Asia/Kolkata (Vercel runs in UTC).
6. Restaurant and dish free text is untrusted. Descriptions never reach the LLM.
7. Unknown allergen or diet data means the dish is blocked (fail closed).
8. No in-memory state and no background timers: the app is serverless.

## Working style
- One module at a time. After each: `pnpm typecheck && pnpm test`.
- No placeholders, mocks or TODOs in delivered code.
- Never commit `.env`. Keep `.env.example` current. The repo is public.
- Explain each non-obvious decision in 2 lines in `ARCHITECTURE.md` as you make it.
- Never report a test or eval number you did not produce by running it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
