# Twiggy Genie — Architecture

## Overview

```
External MCP client (Claude, Cursor, Inspector)      Browser (Genie UI)
        | Authorization: Bearer <token>                    | HttpOnly session cookie
        v                                                  v
+--------------------- Next.js App Router (Vercel sin1) ---------------------+
|  POST /mcp (stateless Streamable HTTP)         POST /api/chat (streaming)  |
|  REST API: auth, profile, restaurants, cart, orders, SSE stream, eval      |
|  Services: auth, profile, geo, guardrails, search, menu, cart, order,      |
|            simulator, memory                                               |
+------------------------------------+---------------------------------------+
                                     v
                           Neon Postgres (pooled)        Google Gemini API
```

## Key Design Decisions
1. **Service-layer guardrails (never prompt-only):** Any external MCP client can call tools directly, and LLMs can be fooled. Enforcing allergen, diet, budget, open-restaurant, and confirmation checks inside `src/server/services/*` guarantees safety regardless of caller.
2. **Fail-closed allergen & diet checks:** `dishes.allergens` allows `NULL`; if unknown and the user has any allergen restriction, the dish is blocked. Diet strictness follows `jain > veg > eggetarian > nonveg` — requests can tighten constraints, never loosen them.
3. **Zero prompt-injection exposure:** Restaurant `description` (8 rows in dataset v1 contain injected instructions) is never selected in search/menu/cart queries and never returned by `present.ts`. Untrusted names are stripped of control/zero-width characters and capped at 80 chars.
4. **Two-step single-use confirmation:** `preview_order` writes a 5-minute confirmation row bound to a SHA-256 hash of `(restaurantId, sorted items, diet, allergens, budget, address)`. `place_order` atomically claims `used_at` in one `UPDATE ... WHERE used_at IS NULL AND expires_at > now()`, locks the cart row `FOR UPDATE`, recomputes the hash, and re-runs all guardrails. Orders > ₹2,000 emit a stage-2 confirmation (`HIGH_VALUE_CONFIRMATION_REQUIRED`).
5. **Time-derived order simulator:** Status (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) is computed from `placedAt`, `cancelledAt`, `now()`, and `SIM_SPEED`. No background workers or timers are needed on serverless. Cancellation uses a conditional `UPDATE` with a cutoff so it cannot race the status transition.
6. **Stateless Streamable HTTP MCP:** Each `POST /mcp` creates a fresh `McpServer` bound to the bearer token's `userId` (SHA-256 hashed in `api_tokens`). `GET`/`DELETE` return `405`.
7. **Genie yes-gate in code:** `src/server/agent/gate.ts` only exposes `place_order` when the user's latest message matches the explicit yes list (English/Hinglish) AND the immediately preceding assistant turn emitted a `confirmation_id`. The server replaces the model's `confirmation_id` with the gated one.
8. **Serverless rate limiting:** Fixed-window rate limits live in the `rate_limits` Postgres table — zero in-memory state.
