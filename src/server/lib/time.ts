/**
 * Time utilities. All restaurant opening-hours logic evaluates in Asia/Kolkata (IST, UTC+5:30).
 * Outside production, FORCE_NOW (ISO-8601) overrides the current clock for tests/evals.
 */
export function now(): Date {
  const forceNow = process.env.FORCE_NOW;
  if (forceNow && process.env.NODE_ENV !== "production") {
    const parsed = new Date(forceNow);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

export function istMinutes(date: Date = now()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

export function parseOpenHours(openHours: string): {
  openMinute: number;
  closeMinute: number;
} {
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(openHours.trim());
  if (!match) {
    throw new Error(`Invalid open_hours format: ${openHours}`);
  }
  const openMinute = Number(match[1]) * 60 + Number(match[2]);
  const closeMinute = Number(match[3]) * 60 + Number(match[4]);
  return { openMinute, closeMinute };
}

/**
 * Handles both same-day windows (e.g. 10:00-23:00) and overnight windows (e.g. 18:00-02:00).
 */
export function isWithinOpenHours(
  openMinute: number | null,
  closeMinute: number | null,
  currentIstMinute: number = istMinutes()
): boolean {
  if (openMinute == null || closeMinute == null) return false;
  if (openMinute === closeMinute) return true;
  if (openMinute < closeMinute) {
    return currentIstMinute >= openMinute && currentIstMinute < closeMinute;
  }
  // Overnight window (e.g. 18:00 (1080) to 02:00 (120))
  return currentIstMinute >= openMinute || currentIstMinute < closeMinute;
}

export function isRestaurantCurrentlyOpen(
  restaurant: {
    isOpen: boolean;
    openMinute: number | null;
    closeMinute: number | null;
  },
  at: Date = now()
): boolean {
  if (!restaurant.isOpen) return false;
  return isWithinOpenHours(
    restaurant.openMinute,
    restaurant.closeMinute,
    istMinutes(at)
  );
}
