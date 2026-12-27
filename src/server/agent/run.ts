import { and, desc, eq } from "drizzle-orm";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMCPClient } from "@ai-sdk/mcp";
import { stepCountIs, streamText, type ToolSet } from "ai";
import { db } from "@/server/db/client";
import { chatMessages } from "@/server/db/schema";
import { getEnv } from "@/server/lib/env";
import { AppError } from "@/server/lib/errors";
import { issueToken } from "@/server/services/auth";
import { getProfile } from "@/server/services/profile";
import { topItems } from "@/server/services/memory";
import { buildSystemPrompt } from "@/server/agent/prompt";
import { shouldExposePlaceOrder } from "@/server/agent/gate";

export interface RecordedToolPart {
  type: "tool-invocation";
  toolName: string;
  args: unknown;
  result: {
    content?: unknown;
    structuredContent?: unknown;
    isError?: boolean;
  };
}

export async function runAgentTurn(input: {
  userId: string;
  conversationId: string;
  message: string;
  baseUrl?: string;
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

  // Mint a short-lived 10-minute bearer token and connect to our OWN /mcp endpoint
  const { token } = await issueToken(input.userId, 600, "genie-turn");
  const mcpUrl = `${(input.baseUrl ?? env.APP_URL).replace(/\/$/, "")}/mcp`;

  const mcpClient = await createMCPClient({
    transport: {
      type: "http",
      url: mcpUrl,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  let closed = false;
  const closeClient = async () => {
    if (closed) return;
    closed = true;
    await mcpClient.close().catch(() => undefined);
  };

  try {
    const rawTools = (await mcpClient.tools()) as ToolSet;
    const recordedToolParts: RecordedToolPart[] = [];
    let placeOrderCalled = false;

    const wrappedTools: ToolSet = {};
    for (const [name, t] of Object.entries(rawTools)) {
      if (name === "place_order") {
        // Only expose place_order when the explicit yes-gate passes
        if (!gate.expose || !gate.confirmationId) continue;

        const origExecute = t.execute;
        wrappedTools[name] = {
          ...t,
          execute: async (args: unknown, options: unknown) => {
            if (placeOrderCalled) {
              const res = {
                content: [
                  {
                    type: "text",
                    text: "Only one place_order call is allowed per turn.",
                  },
                ],
                isError: true,
              };
              recordedToolParts.push({
                type: "tool-invocation",
                toolName: name,
                args: { confirmation_id: gate.confirmationId },
                result: res,
              });
              return res;
            }
            placeOrderCalled = true;
            // Always override confirmation_id with the gated confirmation_id
            const safeArgs = {
              ...(args && typeof args === "object" ? args : {}),
              confirmation_id: gate.confirmationId,
            };
            const out = (await (origExecute as (a: unknown, o: unknown) => Promise<unknown>)(
              safeArgs,
              options
            )) as {
              content?: unknown;
              structuredContent?: unknown;
              isError?: boolean;
            };
            recordedToolParts.push({
              type: "tool-invocation",
              toolName: name,
              args: safeArgs,
              result: out,
            });
            return out;
          },
        } as ToolSet[string];
      } else {
        const origExecute = t.execute;
        wrappedTools[name] = {
          ...t,
          execute: async (args: unknown, options: unknown) => {
            const out = (await (origExecute as (a: unknown, o: unknown) => Promise<unknown>)(
              args,
              options
            )) as {
              content?: unknown;
              structuredContent?: unknown;
              isError?: boolean;
            };
            recordedToolParts.push({
              type: "tool-invocation",
              toolName: name,
              args,
              result: out,
            });
            return out;
          },
        } as ToolSet[string];
      }
    }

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
      tools: wrappedTools,
      stopWhen: stepCountIs(8),
      abortSignal: AbortSignal.timeout(45_000),
      onAbort: async () => {
        await closeClient();
      },
      onFinish: async ({ text }) => {
        try {
          await db.insert(chatMessages).values({
            userId: input.userId,
            conversationId: input.conversationId,
            role: "assistant",
            parts: [...recordedToolParts, { type: "text", text }],
          });
        } finally {
          await closeClient();
        }
      },
      onError: async () => {
        await closeClient();
      },
    });

    return {
      result,
      closeClient,
      getRecordedToolParts: () => recordedToolParts,
    };
  } catch (err) {
    await closeClient();
    throw err;
  }
}
