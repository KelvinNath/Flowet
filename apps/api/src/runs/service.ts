import {
  runStatusSchema,
  type ApiError,
  type FlowStats,
  type Run,
  type RunListResponse,
  type RunStatus,
} from "@flowlet/shared";
import type { FlowRepository } from "../db/flows";
import type { RunRepository, StoredRun } from "../db/runs";
import { flowNotFoundError, queryError, runNotFoundError } from "../http/errors";
import { decodeRunCursor, encodeRunCursor } from "./cursor";

/** An omitted status returns every run. */
export const defaultRunListLimit = 20;

/** Requests above this limit are rejected. They are not capped. */
export const maxRunListLimit = 100;

type Success<T> = { ok: true; value: T };
type Failure = { ok: false; status: 400 | 404; error: ApiError };

export type RunListParams = {
  status?: string;
  limit?: string;
  cursor?: string;
};

export function createRunHistoryService(flows: FlowRepository, runs: RunRepository) {
  return {
    async list(flowId: string, params: RunListParams): Promise<Success<RunListResponse> | Failure> {
      const flow = await flows.findById(flowId);
      if (!flow) {
        return { ok: false, status: 404, error: flowNotFoundError() };
      }

      const status = parseStatus(params.status);
      if (!status.ok) {
        return status;
      }
      const limit = parseLimit(params.limit);
      if (!limit.ok) {
        return limit;
      }
      const cursor = parseCursor(params.cursor);
      if (!cursor.ok) {
        return cursor;
      }

      const rows = await runs.listByFlow({
        flowId,
        status: status.value,
        cursor: cursor.value,
        limit: limit.value + 1,
      });
      const page = rows.slice(0, limit.value);
      const last = page.at(-1);
      return {
        ok: true,
        value: {
          items: page.map(toSummary),
          nextCursor:
            rows.length > limit.value && last
              ? encodeRunCursor(last.startedAt, last.id)
              : null,
        },
      };
    },

    async get(runId: string): Promise<Success<Run> | Failure> {
      const run = await runs.findById(runId);
      if (!run) {
        return { ok: false, status: 404, error: runNotFoundError() };
      }
      return { ok: true, value: toRun(run) };
    },

    async stats(flowId: string): Promise<Success<FlowStats> | Failure> {
      const flow = await flows.findById(flowId);
      if (!flow) {
        return { ok: false, status: 404, error: flowNotFoundError() };
      }
      const row = await runs.stats(flowId);
      return {
        ok: true,
        value: {
          total: row.total,
          success: row.success,
          failed: row.failed,
          filtered: row.filtered,
          avgDurationMs: row.avgDurationMs,
          lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
        },
      };
    },
  };
}

function parseStatus(
  value: string | undefined,
): Success<RunStatus | null> | Failure {
  const status = value?.trim() ?? "";
  if (status.length === 0) {
    return { ok: true, value: null };
  }
  const parsed = runStatusSchema.safeParse(status);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: queryError("Status must be success, failed, or filtered"),
    };
  }
  return { ok: true, value: parsed.data };
}

function parseLimit(value: string | undefined): Success<number> | Failure {
  const limit = value?.trim() ?? "";
  if (limit.length === 0) {
    return { ok: true, value: defaultRunListLimit };
  }
  if (!/^(0|[1-9]\d*)$/.test(limit)) {
    return { ok: false, status: 400, error: queryError("Limit must be an integer") };
  }
  const parsed = Number(limit);
  if (parsed < 1) {
    return { ok: false, status: 400, error: queryError("Limit must be at least 1") };
  }
  if (parsed > maxRunListLimit) {
    return { ok: false, status: 400, error: queryError("Limit must be at most 100") };
  }
  return { ok: true, value: parsed };
}

function parseCursor(
  value: string | undefined,
): Success<{ startedAt: Date; id: string } | null> | Failure {
  const cursor = value?.trim() ?? "";
  if (cursor.length === 0) {
    return { ok: true, value: null };
  }
  const decoded = decodeRunCursor(cursor);
  if (!decoded) {
    return { ok: false, status: 400, error: queryError("Cursor is invalid") };
  }
  return { ok: true, value: decoded };
}

function toSummary(row: {
  id: string;
  flowId: string;
  status: RunStatus;
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
  error: string | null;
}) {
  return {
    id: row.id,
    flowId: row.flowId,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt.toISOString(),
    durationMs: row.durationMs,
    error: row.error,
  };
}

function toRun(run: StoredRun): Run {
  return {
    id: run.id,
    flowId: run.flowId,
    status: run.status,
    payload: run.payload,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt.toISOString(),
    durationMs: run.durationMs,
    error: run.error,
    steps: run.steps.map((step) => ({
      position: step.position,
      type: step.type,
      status: step.status,
      input: step.input,
      output: step.output,
      error: step.error,
      durationMs: step.durationMs,
    })),
  };
}
