export type RunCursor = {
  startedAt: Date;
  id: string;
};

/** Opaque page token. The value is the last row's startedAt and id. */
export function encodeRunCursor(startedAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ startedAt: startedAt.toISOString(), id }),
    "utf8",
  ).toString("base64url");
}

export function decodeRunCursor(value: string): RunCursor | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (typeof record.startedAt !== "string" || typeof record.id !== "string") {
      return null;
    }
    if (record.id.length === 0) {
      return null;
    }
    const startedAt = new Date(record.startedAt);
    if (Number.isNaN(startedAt.getTime())) {
      return null;
    }
    return { startedAt, id: record.id };
  } catch {
    return null;
  }
}
