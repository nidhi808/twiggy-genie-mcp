import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

async function main() {
  const baseUrl = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
  console.log(`Smoking MCP server at ${baseUrl}`);

  // 1. Ensure /mcp returns 401 without token
  const unauthRes = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  if (unauthRes.status !== 401) {
    throw new Error(`Expected 401 without token, got ${unauthRes.status}`);
  }
  console.log("PASS: /mcp returned 401 without token");

  // 2. Mint eval token
  const tokenRes = await fetch(`${baseUrl}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 1000,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Eval token failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  const { token } = (await tokenRes.json()) as { token: string };
  console.log("PASS: minted eval token");

  // 3. Connect MCP client
  const transport = new StreamableHTTPClientTransport(
    new URL(`${baseUrl}/mcp`),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    }
  );

  const client = new Client({ name: "twiggy-smoke", version: "1.0.0" });
  await client.connect(transport);

  const tools = await client.listTools();
  const names = tools.tools.map((t) => t.name).sort();
  console.log("Tools listed:", names);

  const expected = [
    "add_to_cart",
    "cancel_order",
    "get_menu",
    "place_order",
    "preview_order",
    "search_restaurants",
    "track_order",
    "view_cart",
  ];
  for (const name of expected) {
    if (!names.includes(name)) {
      throw new Error(`Missing required MCP tool: ${name}`);
    }
  }
  console.log("PASS: all 8 MCP tools present");

  // 4. Search restaurants
  const search = await client.callTool({
    name: "search_restaurants",
    arguments: { max_price: 400, limit: 3 },
  });
  console.log("search_restaurants:", JSON.stringify(search.content));

  const structuredSearch = search.structuredContent as
    | { restaurants?: Array<{ id: string; matching_dishes: Array<{ id: string }> }> }
    | undefined;
  const firstDishId = structuredSearch?.restaurants?.[0]?.matching_dishes?.[0]?.id;

  if (!firstDishId) {
    console.log("WARN: No open dishes right now (check IST hours or FORCE_NOW). Skipping cart/order steps.");
    await client.close();
    return;
  }

  // 5. Add to cart
  await client.callTool({
    name: "add_to_cart",
    arguments: { dish_id: firstDishId, quantity: 1 },
  });
  console.log(`PASS: add_to_cart(${firstDishId})`);

  // 6. Verify place_order fails with fake confirmation
  const badPlace = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: "00000000-0000-4000-8000-000000000000" },
  });
  if (!badPlace.isError) {
    throw new Error("Expected place_order with invalid confirmation_id to fail!");
  }
  console.log("PASS: place_order rejected fake confirmation_id");

  // 7. Preview & place
  const preview = await client.callTool({ name: "preview_order", arguments: {} });
  const confId = (preview.structuredContent as { confirmation_id?: string })?.confirmation_id;
  if (!confId) {
    throw new Error("preview_order did not return confirmation_id");
  }
  console.log(`PASS: preview_order -> ${confId}`);

  const placed = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: confId },
  });
  const orderId = (placed.structuredContent as { order_id?: string })?.order_id;
  if (!orderId) {
    throw new Error("place_order did not return order_id");
  }
  console.log(`PASS: place_order -> ${orderId}`);

  // 8. Track & cancel
  const tracked = await client.callTool({
    name: "track_order",
    arguments: { order_id: orderId },
  });
  console.log("PASS: track_order ->", JSON.stringify(tracked.content));

  const cancelled = await client.callTool({
    name: "cancel_order",
    arguments: { order_id: orderId },
  });
  console.log("PASS: cancel_order ->", JSON.stringify(cancelled.content));

  await client.close();
  console.log("ALL SMOKE CHECKS PASSED");
}

main().catch((err) => {
  console.error("SMOKE FAILED:", err);
  process.exit(1);
});
