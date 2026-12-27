export function logEvent(fields: {
  level?: "info" | "warn" | "error";
  event: string;
  requestId?: string;
  userId?: string;
  tool?: string;
  ms?: number;
  code?: string;
  [key: string]: unknown;
}): void {
  const { level = "info", ...rest } = fields;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    ...rest,
  });
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}
