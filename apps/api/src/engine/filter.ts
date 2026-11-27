import type { FilterStep } from "@flowlet/shared";
import { lookupPath } from "./path";

export type FilterOutput = {
  matched: boolean;
  found: boolean;
  value: unknown;
};

export type FilterEvaluation =
  | { status: "matched"; output: FilterOutput }
  | { status: "rejected"; output: FilterOutput }
  | { status: "invalid"; error: string; output: FilterOutput };

/**
 * A missing path does not satisfy any operator, including `neq` and `eq null`.
 * A stored null is a real value and can match `eq null`.
 * `eq` and `neq` use deep equality and never coerce. Different types are not equal.
 * `gt` and `lt` run only when both sides are finite numbers.
 * `contains` runs only when both sides are strings.
 * Any other `gt`, `lt`, or `contains` pair fails the step instead of coercing.
 */
export function evaluateFilter(step: FilterStep, data: unknown): FilterEvaluation {
  const lookup = lookupPath(data, step.field);
  const output = {
    matched: false,
    found: lookup.found,
    value: lookup.value,
  };

  if (!lookup.found) {
    return { status: "rejected", output };
  }

  switch (step.operator) {
    case "eq":
      output.matched = sameValue(lookup.value, step.value);
      return { status: output.matched ? "matched" : "rejected", output };
    case "neq":
      output.matched = !sameValue(lookup.value, step.value);
      return { status: output.matched ? "matched" : "rejected", output };
    case "gt":
    case "lt":
      return compareNumbers(step.operator, lookup.value, step.value, output);
    case "contains":
      return compareContains(lookup.value, step.value, output);
  }
}

function compareNumbers(
  operator: "gt" | "lt",
  actual: unknown,
  expected: unknown,
  output: FilterOutput,
): FilterEvaluation {
  if (!isFiniteNumber(actual) || !isFiniteNumber(expected)) {
    return {
      status: "invalid",
      error: `Filter comparison ${operator} requires numbers, found ${valueKind(actual)} and ${valueKind(expected)}`,
      output,
    };
  }

  output.matched = operator === "gt" ? actual > expected : actual < expected;
  return { status: output.matched ? "matched" : "rejected", output };
}

function compareContains(
  actual: unknown,
  expected: unknown,
  output: FilterOutput,
): FilterEvaluation {
  if (typeof actual !== "string" || typeof expected !== "string") {
    return {
      status: "invalid",
      error: `Filter comparison contains requires strings, found ${valueKind(actual)} and ${valueKind(expected)}`,
      output,
    };
  }

  output.matched = actual.includes(expected);
  return { status: output.matched ? "matched" : "rejected", output };
}

function sameValue(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }
  if (typeof left !== typeof right) {
    return false;
  }
  if (left === null || right === null) {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    return left.every((item, index) => sameValue(item, right[index]));
  }
  if (typeof left === "object" && typeof right === "object") {
    const leftRecord = left as Record<string, unknown>;
    const rightRecord = right as Record<string, unknown>;
    const leftKeys = Object.keys(leftRecord);
    if (leftKeys.length !== Object.keys(rightRecord).length) {
      return false;
    }
    return leftKeys.every(
      (key) => Object.hasOwn(rightRecord, key) && sameValue(leftRecord[key], rightRecord[key]),
    );
  }
  return false;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function valueKind(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  return typeof value;
}
