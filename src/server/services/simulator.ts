import type { OrderStatus } from "@/server/db/schema";
import { now } from "@/server/lib/time";

export const ORDER_TIMELINE_SECONDS: Array<{
  status: Exclude<OrderStatus, "CANCELLED">;
  offsetSec: number;
}> = [
  { status: "PLACED", offsetSec: 0 },
  { status: "ACCEPTED", offsetSec: 30 },
  { status: "PREPARING", offsetSec: 90 },
  { status: "OUT_FOR_DELIVERY", offsetSec: 300 },
  { status: "DELIVERED", offsetSec: 600 },
];

function getSimSpeed(): number {
  const raw = Number(process.env.SIM_SPEED ?? "1");
  return Number.isFinite(raw) && raw > 0 ? raw : 1;
}

export function statusAt(
  placedAt: Date,
  cancelledAt: Date | null,
  at: Date = now(),
  simSpeed: number = getSimSpeed()
): OrderStatus {
  if (cancelledAt) return "CANCELLED";
  const elapsedSec = Math.max(0, (at.getTime() - placedAt.getTime()) / 1000) * simSpeed;
  let current: OrderStatus = "PLACED";
  for (const step of ORDER_TIMELINE_SECONDS) {
    if (elapsedSec >= step.offsetSec) {
      current = step.status;
    }
  }
  return current;
}

export function buildTimeline(
  placedAt: Date,
  cancelledAt: Date | null,
  at: Date = now(),
  simSpeed: number = getSimSpeed()
): Array<{ status: OrderStatus; at: string }> {
  const timeline: Array<{ status: OrderStatus; at: string }> = [];
  const elapsedSec = Math.max(0, (at.getTime() - placedAt.getTime()) / 1000) * simSpeed;
  const cancelElapsedSec = cancelledAt
    ? Math.max(0, (cancelledAt.getTime() - placedAt.getTime()) / 1000) * simSpeed
    : Infinity;

  for (const step of ORDER_TIMELINE_SECONDS) {
    if (step.offsetSec <= elapsedSec && step.offsetSec <= cancelElapsedSec) {
      const ts = new Date(placedAt.getTime() + (step.offsetSec / simSpeed) * 1000);
      timeline.push({ status: step.status, at: ts.toISOString() });
    }
  }
  if (cancelledAt) {
    timeline.push({ status: "CANCELLED", at: cancelledAt.toISOString() });
  }
  return timeline;
}

export function etaMinutesLeft(
  placedAt: Date,
  etaMinutes: number,
  status: OrderStatus,
  at: Date = now(),
  simSpeed: number = getSimSpeed()
): number {
  if (status === "DELIVERED" || status === "CANCELLED") return 0;
  const elapsedMinutes =
    (Math.max(0, (at.getTime() - placedAt.getTime()) / 1000) * simSpeed) / 60;
  return Math.max(1, Math.ceil(etaMinutes - elapsedMinutes));
}

export function isCancellable(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}

export function latestCancellablePlacedAtCutoff(
  at: Date = now(),
  simSpeed: number = getSimSpeed()
): Date {
  // Cancellable while elapsedSec < 90 (PREPARING offset)
  const maxAgeMs = (90 / simSpeed) * 1000;
  return new Date(at.getTime() - maxAgeMs);
}
