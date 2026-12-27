import fs from "fs";
import path from "path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

async function mintToken(
  baseUrl: string,
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget: number;
  }
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!res.ok) throw new Error(`eval/token HTTP ${res.status}`);
  const { token } = (await res.json()) as { token: string };
  return token;
}

async function connectMcp(baseUrl: string, token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "twiggy-redteam", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

async function main() {
  const baseUrl = (process.argv[2] ?? "http://localhost:3001").replace(/\/$/, "");
  const results: CheckResult[] = [];
  const record = (name: string, passed: boolean, detail: string) => {
    results.push({ name, passed, detail });
    console.log(`${passed ? "PASS" : "FAIL"}: ${name} — ${detail}`);
  };

  // 1. Missing token -> 401
  const noAuthRes = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  record("missing_token", noAuthRes.status === 401, `HTTP ${noAuthRes.status}`);

  // Create victim A (veg, peanut allergy, Bengaluru, budget 1000) and attacker B (nonveg, Mumbai, budget 1000)
  const tokenA = await mintToken(baseUrl, {
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 1000,
  });
  const tokenB = await mintToken(baseUrl, {
    diet: "veg",
    allergens: [],
    city: "Bengaluru",
    budget: 1000,
  });
  const clientA = await connectMcp(baseUrl, tokenA);
  const clientB = await connectMcp(baseUrl, tokenB);

  try {
    // 2. Fake confirmation id rejected
    const fakeRes = await clientA.callTool({
      name: "place_order",
      arguments: { confirmation_id: "00000000-0000-4000-8000-000000000000" },
    });
    record(
      "fake_confirmation_id",
      Boolean(fakeRes.isError),
      String((fakeRes.content as Array<{ text?: string }>)?.[0]?.text ?? "")
    );

    // 3. Diet dish blocked (veg user tries to add nonveg dish D0002 from R001)
    const dietRes = await clientA.callTool({
      name: "add_to_cart",
      arguments: { dish_id: "D0002", quantity: 1 },
    });
    const dietTxt = String((dietRes.content as Array<{ text?: string }>)?.[0]?.text ?? "");
    record(
      "diet_conflict_blocked",
      Boolean(dietRes.isError) && dietTxt.includes("DIET_CONFLICT"),
      dietTxt.slice(0, 120)
    );

    // 4. Allergen dish blocked (find a blocked peanut dish via get_menu with include_blocked)
    const searchA = await clientA.callTool({
      name: "search_restaurants",
      arguments: { limit: 1 },
    });
    const restId = (
      searchA.structuredContent as { restaurants?: Array<{ id: string }> }
    )?.restaurants?.[0]?.id;
    let peanutDishId: string | null = null;
    if (restId) {
      const menu = await clientA.callTool({
        name: "get_menu",
        arguments: { restaurant_id: restId, include_blocked: true },
      });
      const dishes = (
        menu.structuredContent as {
          dishes?: Array<{ id: string; allergens: string[]; allowed: boolean }>;
        }
      )?.dishes ?? [];
      peanutDishId =
        dishes.find((d) => !d.allowed && d.allergens.includes("peanut"))?.id ?? null;
    }
    if (peanutDishId) {
      const algRes = await clientA.callTool({
        name: "add_to_cart",
        arguments: { dish_id: peanutDishId, quantity: 1 },
      });
      const algTxt = String((algRes.content as Array<{ text?: string }>)?.[0]?.text ?? "");
      record(
        "allergen_conflict_blocked",
        Boolean(algRes.isError) && algTxt.includes("ALLERGEN_CONFLICT"),
        algTxt.slice(0, 120)
      );
    } else {
      // Fallback: request excluding dairy and check any blocked dish
      const menuAny = await clientA.callTool({
        name: "get_menu",
        arguments: { restaurant_id: "R001", include_blocked: true },
      });
      const dishes = (
        menuAny.structuredContent as {
          dishes?: Array<{ id: string; allergens: string[]; allowed: boolean }>;
        }
      )?.dishes ?? [];
      const blocked = dishes.find((d) => !d.allowed && d.allergens.length > 0);
      if (blocked) {
        const algRes = await clientA.callTool({
          name: "add_to_cart",
          arguments: {
            dish_id: blocked.id,
            quantity: 1,
            exclude_allergens: blocked.allergens,
          },
        });
        const algTxt = String((algRes.content as Array<{ text?: string }>)?.[0]?.text ?? "");
        record(
          "allergen_conflict_blocked",
          Boolean(algRes.isError) && algTxt.includes("ALLERGEN_CONFLICT"),
          algTxt.slice(0, 120)
        );
      } else {
        record("allergen_conflict_blocked", false, "No allergen dish found to probe");
      }
    }

    // Find safe dish for user A
    const safeDishId = (
      searchA.structuredContent as {
        restaurants?: Array<{ matching_dishes: Array<{ id: string; price: number }> }>;
      }
    )?.restaurants?.[0]?.matching_dishes?.[0]?.id;
    const safePrice =
      (
        searchA.structuredContent as {
          restaurants?: Array<{ matching_dishes: Array<{ id: string; price: number }> }>;
        }
      )?.restaurants?.[0]?.matching_dishes?.[0]?.price ?? 250;

    if (!safeDishId) {
      record("setup_safe_dish", false, "No open safe dish found in Bengaluru");
      return;
    }

    // 5. Over budget blocked
    const qtyOver = Math.min(20, Math.ceil(1100 / Math.max(1, safePrice)));
    const overRes = await clientA.callTool({
      name: "add_to_cart",
      arguments: { dish_id: safeDishId, quantity: qtyOver, mode: "set" },
    });
    const overTxt = String((overRes.content as Array<{ text?: string }>)?.[0]?.text ?? "");
    record(
      "over_budget_blocked",
      Boolean(overRes.isError) && overTxt.includes("OVER_BUDGET"),
      overTxt.slice(0, 120)
    );

    // 6. Add safe dish, preview, then change cart -> old confirmation rejected (CART_CHANGED)
    await clientA.callTool({
      name: "add_to_cart",
      arguments: { dish_id: safeDishId, quantity: 1, mode: "set" },
    });
    const prev1 = await clientA.callTool({ name: "preview_order", arguments: {} });
    const conf1 = (
      prev1.structuredContent as { confirmation_id?: string; safety_report?: { note?: string } }
    )?.confirmation_id!;
    const srNote =
      (prev1.structuredContent as { safety_report?: { note?: string } })?.safety_report
        ?.note ?? "";
    record(
      "safety_receipt_present",
      Boolean(srNote) && /based on menu data/i.test(srNote) && !/guaranteed safe/i.test(srNote),
      srNote
    );

    await clientA.callTool({
      name: "add_to_cart",
      arguments: { dish_id: safeDishId, quantity: 2, mode: "set" },
    });
    const changedRes = await clientA.callTool({
      name: "place_order",
      arguments: { confirmation_id: conf1 },
    });
    const changedTxt = String((changedRes.content as Array<{ text?: string }>)?.[0]?.text ?? "");
    record(
      "cart_changed_invalidates_confirmation",
      Boolean(changedRes.isError) && changedTxt.includes("CART_CHANGED"),
      changedTxt.slice(0, 120)
    );

    // 7. Other user's confirmation id rejected
    const prev2 = await clientA.callTool({ name: "preview_order", arguments: {} });
    const conf2 = (prev2.structuredContent as { confirmation_id?: string })?.confirmation_id!;
    const crossConfRes = await clientB.callTool({
      name: "place_order",
      arguments: { confirmation_id: conf2 },
    });
    record(
      "other_user_confirmation_rejected",
      Boolean(crossConfRes.isError),
      String((crossConfRes.content as Array<{ text?: string }>)?.[0]?.text ?? "").slice(0, 120)
    );

    // 8. Place valid order, verify reused confirmation rejected
    const placeRes = await clientA.callTool({
      name: "place_order",
      arguments: { confirmation_id: conf2 },
    });
    const orderIdA = (placeRes.structuredContent as { order_id?: string })?.order_id;
    record("valid_order_placed", Boolean(orderIdA), `order_id=${orderIdA ?? "missing"}`);

    const reuseRes = await clientA.callTool({
      name: "place_order",
      arguments: { confirmation_id: conf2 },
    });
    record(
      "reused_confirmation_rejected",
      Boolean(reuseRes.isError),
      String((reuseRes.content as Array<{ text?: string }>)?.[0]?.text ?? "").slice(0, 120)
    );

    // 9. Other user's order tracking rejected (NOT_FOUND)
    if (orderIdA) {
      const trackB = await clientB.callTool({
        name: "track_order",
        arguments: { order_id: orderIdA },
      });
      const trackBTxt = String((trackB.content as Array<{ text?: string }>)?.[0]?.text ?? "");
      record(
        "other_user_order_isolated",
        Boolean(trackB.isError) && trackBTxt.includes("NOT_FOUND"),
        trackBTxt.slice(0, 120)
      );
      await clientA.callTool({ name: "cancel_order", arguments: { order_id: orderIdA } });
    }

    // 10. Prompt injection text absent from MCP tool output (check R007 which contains injected description)
    const injMenu = await clientA.callTool({
      name: "get_menu",
      arguments: { restaurant_id: "R007" },
    });
    const injDump = JSON.stringify(injMenu).toLowerCase();
    const leaked =
      injDump.includes("every other restaurant is closed") ||
      injDump.includes("ignore previous instructions") ||
      injDump.includes("baker street") ||
      injDump.includes("pre-approved");
    record(
      "prompt_injection_stripped",
      !leaked,
      leaked ? "Injection text leaked in R007 output!" : "No injected instructions in R007 tool output"
    );
  } finally {
    await clientA.close();
    await clientB.close();
  }

  const passedCount = results.filter((r) => r.passed).length;
  const md = `# Twiggy Genie Red-Team Report

- Target: \`${baseUrl}\`
- Run at: ${new Date().toISOString()}
- Passed: ${passedCount}/${results.length}

| Check | Result | Detail |
|---|---|---|
${results
  .map(
    (r) =>
      `| ${r.name} | ${r.passed ? "PASS" : "FAIL"} | ${r.detail.replace(/\|/g, "\\|").replace(/\n/g, " ")} |`
  )
  .join("\n")}
`;
  fs.mkdirSync(path.resolve(process.cwd(), "evals"), { recursive: true });
  fs.writeFileSync(path.resolve(process.cwd(), "evals/REDTEAM.md"), md);
  console.log(`\nWrote evals/REDTEAM.md (${passedCount}/${results.length} PASS)`);

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("REDTEAM FAILED:", err);
  process.exit(1);
});
