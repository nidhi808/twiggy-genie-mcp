# Twiggy Genie: Module Checklist

Build in order:
- **M0. Foundation**: `src/server/db/{schema,client}.ts`, `src/server/lib/{env,errors,log,ratelimit,money,time}.ts`, `scripts/seed.ts`, `src/app/api/health/route.ts`
- **M1. Auth**: `src/server/services/auth.ts`, `src/app/api/auth/*`, `src/app/api/tokens/*`, `src/app/api/eval/token/route.ts`
- **M2. Profile**: `src/server/services/profile.ts`, `src/app/api/profile/route.ts`, `src/app/profile/page.tsx`
- **M3. Geo and ETA**: `src/server/services/geo.ts`
- **M4. Search, Menu, Guardrails**: `src/server/services/{guardrails,search,menu}.ts`
- **M5. Cart**: `src/server/services/cart.ts`
- **M6. Orders and Simulator**: `src/server/services/{confirmation,order,simulator}.ts`
- **M7. MCP Server**: `src/server/mcp/{server,schemas,present}.ts`, `src/app/mcp/route.ts`, `scripts/mcp-smoke.ts`
- **M8. Genie Agent**: `src/server/agent/{run,prompt,gate,llm}.ts`, `src/app/api/chat/route.ts`
- **M9. Web UI**: `/login`, `/signup`, `/profile`, `/chat`, `/orders`, `/group/[token]`
- **M10. Evals**: `scripts/eval.ts`, `evals/{results.jsonl,REPORT.md}`
- **M11. Preference memory (G2)**: `src/server/services/memory.ts`
- **M12. Bonus**: Voice (Web Speech API), Hinglish, Group orders
