import type { Step, StepRecord, RunStatus } from "@flowlet/shared";
import { evaluateFilter } from "./filter";
import { httpTimeoutMs, performHttpRequest, type FetchLike } from "./http";
import { applyTransform } from "./transform";

export type ExecuteOptions = {
  fetch?: FetchLike;
  timeoutMs?: number;
  now?: () => number;
};

export type ExecutionResult = {
  status: RunStatus;
  error: string | null;
  durationMs: number;
  steps: StepRecord[];
};

/**
 * A filter that evaluates to false is a successful step. The run status is
 * `filtered`, and every later step is skipped. A failed comparison or HTTP
 * request fails that step and the run, and later steps are skipped too.
 * Skipped steps record null input, output, and error. Positions start at 0.
 * Current data starts as the event. Only a transform replaces it.
 */
export async function executeSteps(
  steps: readonly Step[],
  event: unknown,
  options: ExecuteOptions = {},
): Promise<ExecutionResult> {
  const now = options.now ?? (() => performance.now());
  const startedAt = now();
  const fetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? httpTimeoutMs;
  let data = event;
  let status: RunStatus = "success";
  let error: string | null = null;
  const records: StepRecord[] = [];

  for (const [position, step] of steps.entries()) {
    if (status !== "success") {
      records.push(skippedRecord(position, step));
      continue;
    }

    const stepStarted = now();
    const outcome = await runStep(step, data, fetch, timeoutMs);
    records.push({
      position,
      type: step.type,
      status: outcome.status,
      input: data,
      output: outcome.output,
      error: outcome.error,
      durationMs: elapsed(stepStarted, now()),
    });

    if (outcome.kind === "continue") {
      data = outcome.data;
      continue;
    }
    status = outcome.kind;
    error = outcome.error;
  }

  return {
    status,
    error,
    durationMs: elapsed(startedAt, now()),
    steps: records,
  };
}

type StepOutcome =
  | {
      kind: "continue";
      status: "success";
      data: unknown;
      output: unknown;
      error: null;
    }
  | {
      kind: "filtered";
      status: "success";
      output: unknown;
      error: null;
    }
  | {
      kind: "failed";
      status: "failed";
      output: unknown;
      error: string;
    };

async function runStep(
  step: Step,
  data: unknown,
  fetch: FetchLike,
  timeoutMs: number,
): Promise<StepOutcome> {
  if (step.type === "filter") {
    const evaluation = evaluateFilter(step, data);
    if (evaluation.status === "invalid") {
      return {
        kind: "failed",
        status: "failed",
        output: evaluation.output,
        error: evaluation.error,
      };
    }
    if (evaluation.status === "rejected") {
      return {
        kind: "filtered",
        status: "success",
        output: evaluation.output,
        error: null,
      };
    }
    return {
      kind: "continue",
      status: "success",
      data,
      output: evaluation.output,
      error: null,
    };
  }

  if (step.type === "transform") {
    const output = applyTransform(step, data);
    return {
      kind: "continue",
      status: "success",
      data: output,
      output,
      error: null,
    };
  }

  const result = await performHttpRequest(step, data, { fetch, timeoutMs });
  if (!result.ok) {
    return {
      kind: "failed",
      status: "failed",
      output: result.output,
      error: result.error,
    };
  }
  return {
    kind: "continue",
    status: "success",
    data,
    output: result.output,
    error: null,
  };
}

function skippedRecord(position: number, step: Step): StepRecord {
  return {
    position,
    type: step.type,
    status: "skipped",
    input: null,
    output: null,
    error: null,
    durationMs: 0,
  };
}

function elapsed(started: number, finished: number): number {
  return Math.max(0, Math.round(finished - started));
}
