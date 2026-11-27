import type { TransformStep } from "@flowlet/shared";
import { lookupPath } from "./path";

/** Each mapping value is a dot path. A missing path becomes null. */
export function applyTransform(
  step: TransformStep,
  data: unknown,
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [field, path] of Object.entries(step.mapping)) {
    const lookup = lookupPath(data, path);
    output[field] = lookup.found ? lookup.value : null;
  }
  return output;
}
