import { z } from "zod";
import { and, asc, desc, eq } from "drizzle-orm";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { stepCountIs, streamText, tool } from "ai";
import { db } from "@/server/db/client";
import { chatMessages } from "@/server/db/schema";
import { getEnv } from "@/server/lib/env";
import { AppError } from "@/server/lib/errors";
import { getProfile } from "@/server/services/profile";
import { topItems } from "@/server/services/memory";
import { searchRestaurants } from "@/server/services/search";
import { getMenu } from "@/server/services/menu";
import { getCart, setCartItem } from "@/server/services/cart";
import {
  cancelOrder,
  placeOrder,
  previewOrder,
  trackOrder,
} from "@/server/services/order";
import { buildSystemPrompt } from "@/server/agent/prompt";
import { shouldExposePlaceOrder } from "@/server/agent/gate";

export async function runAgentTurn(input: {
  userId: string;
  conversationId: string;
  message: string;
}) {
  const env = getEnv();
  if (!env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new AppError(
      "INTERNAL",
      "GOOGLE_GENERATIVE_AI_API_KEY is not configured on the server."
    );
  }

  const profile = await getProfile(input.userId);
  const favorites = await topItems(input.userId, 3);

  // Load last 20 messages from DB (prevents client history forgery)
  const historyRows = await db
    .select({
      role: chatMessages.role,
      parts: chatMessages.parts,
    })
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.userId, input.userId),
        eq(chatMessages.conversationId, input.conversationId)
      )
    )
    .orderBy(desc(chatMessages.createdAt))
    .limit(20);

  const orderedHistory = historyRows.reverse();
  const prevAssistant = [...orderedHistory]
    .reverse()
    .find((m) => m.role === "assistant");

  const gate = shouldExposePlaceOrder({
    latestUserMessage: input.message,
    previousAssistantParts: prevAssistant?.parts ?? [],
  });

  // Save incoming user message
  await db.insert(chatMessages).values({
    userId: input.userId,
    conversationId: input.conversationId,
    role: "user",
    parts: [{ type: "text", text: input.message }],
  });

  const messages: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const row of orderedHistory) {
    if (row.role !== "user" && row.role !== "assistant") continue;
    const parts = Array.isArray(row.parts) ? row.parts : [];
    const text = parts
      .filter(
        (p): p is { type: string; text: string } =>
          !!p &&
          typeof p === "object" &&
          (p as { type?: string }).type === "text" &&
          typeof (p as { text?: string }).text === "string"
      )
      .map((p) => p.text)
      .join("\n")
      .trim();
    if (text) {
      messages.push({ role: row.role, content: text });
    }
  }
  messages.push({ role: "user", content: input.message });

  const recordedToolParts: Array<{
    type: "tool-invocation";
    toolName: string;
    args: unknown;
    result: unknown;
  }> = [];

  let placeOrderCalled = false;

  const tools = {
    search_restaurants: tool({
      description:
        "Search open restaurants in the user's city with safe matching dishes.",
      inputSchema: z.object({
        query: z.string().max(100).optional(),
        cuisine: z.string().max(50).optional(),
        veg_only: z.boolean().optional(),
        max_price: z.number().positive().optional(),
        min_rating: z.number().min(0).max(5).optional(),
        max_eta_minutes: z.number().int().positive().optional(),
        spice_level: z.number().int().min(0).max(5).optional(),
        diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
        exclude_allergens: z.array(z.string()).optional(),
        limit: z.number().int().min(1).max(10).optional(),
      }),
      execute: async (args) => {
        const res = await searchRestaurants({
          userId: input.userId,
          query: args.query,
          cuisine: args.cuisine,
          vegOnly: args.veg_only,
          maxPrice: args.max_price,
          minRating: args.min_rating,
          maxEtaMinutes: args.max_eta_minutes,
          spiceLevel: args.spice_level,
          diet: args.diet,
          excludeAllergens: args.exclude_allergens,
          limit: args.limit,
        });
        recordedToolParts.push({
          type: "tool-invocation",
          toolName: "search_restaurants",
          args,
          result: res,
        });
        return res;
      },
    }),
    get_menu: tool({
      description: "Get a restaurant's menu filtered by user constraints.",
      inputSchema: z.object({
        restaurant_id: z.string(),
        diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
        exclude_allergens: z.array(z.string()).optional(),
        max_price: z.number().positive().optional(),
        include_blocked: z.boolean().optional(),
      }),
      execute: async (args) => {
        try {
          const res = await getMenu({
            userId: input.userId,
            restaurantId: args.restaurant_id,
            diet: args.diet,
            excludeAllergens: args.exclude_allergens,
            maxPrice: args.max_price,
            includeBlocked: args.include_blocked,
          });
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "get_menu",
            args,
            result: res,
          });
          return res;
        } catch (err) {
          const e = { error: err instanceof Error ? err.message : String(err) };
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "get_menu",
            args,
            result: e,
          });
          return e;
        }
      },
    }),
    add_to_cart: tool({
      description:
        "Add, update, or remove (mode='set', quantity=0) a dish in the cart.",
      inputSchema: z.object({
        dish_id: z.string(),
        quantity: z.number().int().min(0).max(20).optional(),
        mode: z.enum(["add", "set"]).optional(),
        budget: z.number().positive().optional(),
        diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
        exclude_allergens: z.array(z.string()).optional(),
        replace_cart: z.boolean().optional(),
      }),
      execute: async (args) => {
        try {
          const cart = await setCartItem({
            userId: input.userId,
            dishId: args.dish_id,
            quantity: args.quantity ?? 1,
            mode: args.mode ?? "add",
            budget: args.budget,
            diet: args.diet,
            excludeAllergens: args.exclude_allergens,
            replaceCart: args.replace_cart,
          });
          const res = { cart };
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "add_to_cart",
            args,
            result: res,
          });
          return res;
        } catch (err) {
          const e = {
            error: err instanceof Error ? err.message : String(err),
            code:
              err instanceof Error && "code" in err
                ? String((err as { code?: unknown }).code)
                : "ERROR",
          };
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "add_to_cart",
            args,
            result: e,
          });
          return e;
        }
      },
    }),
    view_cart: tool({
      description: "View the current cart.",
      inputSchema: z.object({}),
      execute: async () => {
        const cart = await getCart(input.userId);
        const res = { cart };
        recordedToolParts.push({
          type: "tool-invocation",
          toolName: "view_cart",
          args: {},
          result: res,
        });
        return res;
      },
    }),
    preview_order: tool({
      description:
        "Preview the order and generate a confirmation_id before placing.",
      inputSchema: z.object({}),
      execute: async () => {
        try {
          const res = await previewOrder(input.userId);
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "preview_order",
            args: {},
            result: res,
          });
          return res;
        } catch (err) {
          const e = {
            error: err instanceof Error ? err.message : String(err),
          };
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "preview_order",
            args: {},
            result: e,
          });
          return e;
        }
      },
    }),
    track_order: tool({
      description: "Track a specific or latest order.",
      inputSchema: z.object({
        order_id: z.string().uuid().optional(),
      }),
      execute: async (args) => {
        try {
          const res = await trackOrder(input.userId, args.order_id);
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "track_order",
            args,
            result: res,
          });
          return res;
        } catch (err) {
          return { error: err instanceof Error ? err.message : String(err) };
        }
      },
    }),
    cancel_order: tool({
      description: "Cancel an order still in PLACED or ACCEPTED status.",
      inputSchema: z.object({
        order_id: z.string().uuid(),
      }),
      execute: async (args) => {
        try {
          const res = await cancelOrder(input.userId, args.order_id);
          recordedToolParts.push({
            type: "tool-invocation",
            toolName: "cancel_order",
            args,
            result: res,
          });
          return res;
        } catch (err) {
          return { error: err instanceof Error ? err.message : String(err) };
        }
      },
    }),
    ...(gate.expose && gate.confirmationId
      ? {
          place_order: tool({
            description: "Place the confirmed order.",
            inputSchema: z.object({
              confirmation_id: z.string().uuid(),
            }),
            execute: async () => {
              if (placeOrderCalled) {
                return { error: "Only one place_order call is allowed per turn." };
              }
              placeOrderCalled = true;
              try {
                // Always replace model's ID with the gated confirmationId
                const res = await placeOrder(input.userId, gate.confirmationId!);
                recordedToolParts.push({
                  type: "tool-invocation",
                  toolName: "place_order",
                  args: { confirmation_id: gate.confirmationId },
                  result: res,
                });
                return res;
              } catch (err) {
                const details =
                  err instanceof AppError ? err.details : undefined;
                const e = {
                  error: err instanceof Error ? err.message : String(err),
                  code:
                    err instanceof AppError ? err.code : "ERROR",
                  confirmation_id:
                    typeof details?.confirmation_id === "string"
                      ? details.confirmation_id
                      : undefined,
                };
                recordedToolParts.push({
                  type: "tool-invocation",
                  toolName: "place_order",
                  args: { confirmation_id: gate.confirmationId },
                  result: e,
                });
                return e;
              }
            },
          }),
        }
      : {}),
  };

  const google = createGoogleGenerativeAI({
    apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY,
  });

  const result = streamText({
    model: google(env.LLM_MODEL),
    system: buildSystemPrompt({
      diet: profile.diet,
      allergens: profile.allergens,
      city: profile.city,
      budget: profile.budget,
      favorites,
    }),
    messages,
    tools,
    stopWhen: stepCountIs(8),
    onFinish: async ({ text }) => {
      await db.insert(chatMessages).values({
        userId: input.userId,
        conversationId: input.conversationId,
        role: "assistant",
        parts: [
          ...recordedToolParts,
          { type: "text", text },
        ],
      });
    },
  });

  return result;
}
