import { requireSession } from "@/server/services/auth";
import { trackOrder } from "@/server/services/order";
import { toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await requireSession(req);
    const { id } = await context.params;

    // Validate ownership immediately before opening stream
    const initial = await trackOrder(userId, id);

    const encoder = new TextEncoder();
    let closed = false;
    const startedAt = Date.now();
    let lastStatus = "";

    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          if (closed) return;
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };

        lastStatus = initial.status;
        send("status", {
          status: initial.status,
          etaMinutesLeft: initial.eta_minutes_left,
          timeline: initial.timeline,
          at: new Date().toISOString(),
        });

        if (initial.status === "DELIVERED" || initial.status === "CANCELLED") {
          closed = true;
          controller.close();
          return;
        }

        const interval = setInterval(async () => {
          if (closed || req.signal.aborted || Date.now() - startedAt > 50_000) {
            clearInterval(interval);
            if (!closed) {
              closed = true;
              controller.close();
            }
            return;
          }
          try {
            const current = await trackOrder(userId, id);
            if (current.status !== lastStatus) {
              lastStatus = current.status;
              send("status", {
                status: current.status,
                etaMinutesLeft: current.eta_minutes_left,
                timeline: current.timeline,
                at: new Date().toISOString(),
              });
            } else {
              send("heartbeat", { at: new Date().toISOString() });
            }
            if (current.status === "DELIVERED" || current.status === "CANCELLED") {
              clearInterval(interval);
              closed = true;
              controller.close();
            }
          } catch {
            clearInterval(interval);
            if (!closed) {
              closed = true;
              controller.close();
            }
          }
        }, 5_000);
      },
      cancel() {
        closed = true;
      },
    });

    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
      },
    });
  } catch (err) {
    return toHttpResponse(err);
  }
}
