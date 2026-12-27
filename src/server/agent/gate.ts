export const YES_PHRASES = new Set([
  "yes",
  "y",
  "confirm",
  "place it",
  "place the order",
  "ok place it",
  "haan",
  "haan kar do",
  "kar do",
  "order kar do",
]);

export function isExplicitYes(message: string): boolean {
  const normalized = message
    .trim()
    .toLowerCase()
    .replace(/[.!?,]+$/g, "")
    .replace(/\s+/g, " ");
  return YES_PHRASES.has(normalized);
}

/**
 * Extracts a pending confirmation_id from the LAST preview_order or place_order
 * tool call in the immediately previous assistant turn.
 */
export function extractPreviousConfirmationId(
  previousAssistantParts: unknown
): string | null {
  if (!Array.isArray(previousAssistantParts)) return null;
  for (let i = previousAssistantParts.length - 1; i >= 0; i--) {
    const part = previousAssistantParts[i];
    if (!part || typeof part !== "object") continue;
    const p = part as Record<string, unknown>;
    const toolName = String(p.toolName ?? p.name ?? "");
    if (toolName === "preview_order" || toolName === "place_order") {
      const output = p.result ?? p.output;
      if (output && typeof output === "object") {
        const o = output as Record<string, unknown>;
        const structured = o.structuredContent as Record<string, unknown> | undefined;
        if (structured && typeof structured.confirmation_id === "string") {
          return structured.confirmation_id;
        }
        if (typeof o.confirmation_id === "string") {
          return o.confirmation_id;
        }
        const content = o.content as Array<{ text?: string }> | undefined;
        const text = content?.[0]?.text ?? "";
        const m = /confirmation_id=([0-9a-f-]{36})/i.exec(text);
        if (m?.[1]) return m[1];
      }
      // If the LAST preview/place returned no confirmation_id (e.g. already placed), do not fall back to an older one
      return null;
    }
  }
  return null;
}

export function shouldExposePlaceOrder(input: {
  latestUserMessage: string;
  previousAssistantParts: unknown;
}): { expose: boolean; confirmationId: string | null } {
  if (!isExplicitYes(input.latestUserMessage)) {
    return { expose: false, confirmationId: null };
  }
  const confirmationId = extractPreviousConfirmationId(
    input.previousAssistantParts
  );
  if (!confirmationId) {
    return { expose: false, confirmationId: null };
  }
  return { expose: true, confirmationId };
}
