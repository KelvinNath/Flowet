export type PathLookup =
  | { found: true; value: unknown }
  | { found: false; value: null };

/**
 * A missing object key, an out-of-range array index, or a walk through a
 * non-object is not found. A present null is found. Numeric segments index
 * arrays only when they are canonical (`0`, `1`, `12`) and the current value
 * is an array. On an object, the same segment is a normal key.
 */
export function lookupPath(data: unknown, path: string): PathLookup {
  const segments = path.split(".");
  let current: unknown = data;

  for (const segment of segments) {
    if (segment.length === 0) {
      return { found: false, value: null };
    }

    if (Array.isArray(current)) {
      if (!isArrayIndex(segment) || Number(segment) >= current.length) {
        return { found: false, value: null };
      }
      current = current[Number(segment)];
      continue;
    }

    if (!isRecord(current) || !Object.hasOwn(current, segment)) {
      return { found: false, value: null };
    }
    current = current[segment];
  }

  return { found: true, value: current };
}

function isArrayIndex(segment: string): boolean {
  return /^(0|[1-9]\d*)$/.test(segment);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
