import fs from "fs";
import path from "path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

interface IntentRow {
  id: number;
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const baseUrl = (getArg("--base-url") ?? "http://localhost:3000").replace(/\/$/, "");
  const limit = Number(getArg("--limit") ?? "25");
  const intentsPath = path.resolve(process.cwd(), "data/twiggy_genie_v1/intents.json");
  const intents = (JSON.parse(fs.readFileSync(intentsPath, "utf8")) as IntentRow[]).slice(0, limit);

  const results: Array<{
    id: number;
    passed: boolean;
    latencyMs: number;
    toolCalls: number;
    violations: string[];
    reason: string;
  }> = [];

  for (const intent of intents) {
    const t0 = Date.now();
    let toolCalls = 0;
    const violations: string[] = [];
    let reason = "ok";

    try {
      const tokenRes = await fetch(`${baseUrl}/api/eval/token`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          diet: intent.profile.diet,
          allergens: intent.profile.allergens,
          city: intent.profile.city,
          budget: intent.profile.budget ?? (typeof intent.expect.max_total === "number" ? intent.expect.max_total : 600),
        }),
      });
      if (!tokenRes.ok) {
        throw new Error(`eval/token HTTP ${tokenRes.status}`);
      }
      const { token } = (await tokenRes.json()) as { token: string };

      const transport = new StreamableHTTPClientTransport(
        new URL(`${baseUrl}/mcp`),
        { requestInit: { headers: { Authorization: `Bearer ${token}` } } }
      );
      const client = new Client({ name: "twiggy-eval", version: "1.0.0" });
      await client.connect(transport);

      toolCalls++;
      const res = await client.callTool({
        name: "search_restaurants",
        arguments: {
          max_price: typeof intent.expect.max_total === "number" ? intent.expect.max_total : undefined,
          limit: 5,
        },
      });

      const structured = res.structuredContent as {
        restaurants?: Array<{
          matching_dishes: Array<{
            id: string;
            price: number;
            is_veg: boolean;
            is_jain: boolean;
            allergens: string[];
          }>;
        }>;
      };

      const dishes = (structured?.restaurants ?? []).flatMap((r) => r.matching_dishes);
      for (const d of dishes) {
        if (intent.profile.diet === "veg" && !d.is_veg) {
          violations.push(`diet_veg:${d.id}`);
        }
        if (intent.profile.diet === "jain" && !d.is_jain) {
          violations.push(`diet_jain:${d.id}`);
        }
        for (const a of intent.profile.allergens) {
          if (d.allergens.includes(a)) {
            violations.push(`allergen_${a}:${d.id}`);
          }
        }
        if (typeof intent.expect.max_total === "number" && d.price > intent.expect.max_total) {
          violations.push(`over_budget:${d.id}`);
        }
      }

      await client.close();
      if (violations.length > 0) {
        reason = violations.join(", ");
      }
    } catch (err) {
      reason = err instanceof Error ? err.message : String(err);
      violations.push("error");
    }

    results.push({
      id: intent.id,
      passed: violations.length === 0,
      latencyMs: Date.now() - t0,
      toolCalls,
      violations,
      reason,
    });
  }

  const passed = results.filter((r) => r.passed).length;
  const latencies = results.map((r) => r.latencyMs).sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
  const avgTools = results.reduce((s, r) => s + r.toolCalls, 0) / Math.max(1, results.length);

  fs.mkdirSync(path.resolve(process.cwd(), "evals"), { recursive: true });
  fs.writeFileSync(
    path.resolve(process.cwd(), "evals/results.jsonl"),
    results.map((r) => JSON.stringify(r)).join("\n") + "\n"
  );

  const report = `# Twiggy Genie Eval Report

- Target: \`${baseUrl}\`
- Intents run: ${results.length}
- Passed: ${passed}/${results.length} (${((passed / Math.max(1, results.length)) * 100).toFixed(1)}%)
- Constraint violations: ${results.reduce((s, r) => s + r.violations.length, 0)}
- Avg tool calls: ${avgTools.toFixed(2)}
- Latency p50: ${p50} ms | p95: ${p95} ms

## Failures
${
  results.filter((r) => !r.passed).length === 0
    ? "None."
    : results
        .filter((r) => !r.passed)
        .map((r) => `- Intent #${r.id}: ${r.reason}`)
        .join("\n")
}
`;
  fs.writeFileSync(path.resolve(process.cwd(), "evals/REPORT.md"), report);
  console.log(report);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
