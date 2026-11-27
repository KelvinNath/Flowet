import type { Pool, PoolClient } from "pg";
import {
  runStatusSchema,
  stepStatusSchema,
  stepTypeSchema,
  type RunStatus,
  type StepRecord,
} from "@flowlet/shared";

export type NewRunStep = StepRecord & {
  id: string;
};

export type NewRun = {
  id: string;
  flowId: string;
  status: RunStatus;
  payload: unknown;
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
  error: string | null;
  steps: NewRunStep[];
};

export type StoredRun = NewRun;

export type RunListRow = {
  id: string;
  flowId: string;
  status: RunStatus;
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
  error: string | null;
};

export type RunListQuery = {
  flowId: string;
  status: RunStatus | null;
  cursor: { startedAt: Date; id: string } | null;
  limit: number;
};

export type RunStatsRow = {
  total: number;
  success: number;
  failed: number;
  filtered: number;
  avgDurationMs: number | null;
  lastRunAt: Date | null;
};

export function createRunRepository(pool: Pool) {
  return {
    async insert(run: NewRun): Promise<void> {
      await withTransaction(pool, async (client) => {
        await client.query(
          `INSERT INTO runs (
             id, flow_id, status, payload, started_at, finished_at, duration_ms, error
           ) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)`,
          [
            run.id,
            run.flowId,
            run.status,
            jsonbRequired(run.payload),
            run.startedAt,
            run.finishedAt,
            run.durationMs,
            run.error,
          ],
        );

        for (const step of run.steps) {
          await client.query(
            `INSERT INTO run_steps (
               id, run_id, position, step_type, status, input, output, error, duration_ms
             ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)`,
            [
              step.id,
              run.id,
              step.position,
              step.type,
              step.status,
              jsonbOptional(step.input),
              jsonbOptional(step.output),
              step.error,
              step.durationMs,
            ],
          );
        }
      });
    },

    async findById(id: string): Promise<StoredRun | null> {
      const runResult = await pool.query<{
        id: string;
        flow_id: string;
        status: string;
        payload: unknown;
        started_at: Date;
        finished_at: Date;
        duration_ms: number;
        error: string | null;
      }>(
        `SELECT id, flow_id, status, payload, started_at, finished_at, duration_ms, error
         FROM runs
         WHERE id = $1`,
        [id],
      );
      const row = runResult.rows[0];
      if (!row) {
        return null;
      }

      const stepResult = await pool.query<{
        id: string;
        position: number;
        step_type: string;
        status: string;
        input: unknown;
        output: unknown;
        error: string | null;
        duration_ms: number;
      }>(
        `SELECT id, position, step_type, status, input, output, error, duration_ms
         FROM run_steps
         WHERE run_id = $1
         ORDER BY position ASC`,
        [id],
      );

      return {
        id: row.id,
        flowId: row.flow_id,
        status: runStatusSchema.parse(row.status),
        payload: row.payload,
        startedAt: row.started_at,
        finishedAt: row.finished_at,
        durationMs: row.duration_ms,
        error: row.error,
        steps: stepResult.rows.map((step) => ({
          id: step.id,
          position: step.position,
          type: stepTypeSchema.parse(step.step_type),
          status: stepStatusSchema.parse(step.status),
          input: step.input,
          output: step.output,
          error: step.error,
          durationMs: step.duration_ms,
        })),
      };
    },

    /**
     * Newest first, using runs_flow_started_idx. A status filter uses
     * runs_flow_status_started_idx. The cursor is the last row of the previous
     * page, compared as (started_at, id) so ties do not skip or repeat.
     */
    async listByFlow(query: RunListQuery): Promise<RunListRow[]> {
      if (!Number.isInteger(query.limit) || query.limit <= 0 || query.limit > 101) {
        throw new Error("Run list limit must be from 1 to 101");
      }

      const conditions = ["flow_id = $1"];
      const params: unknown[] = [query.flowId];
      if (query.status) {
        params.push(query.status);
        conditions.push(`status = $${params.length}`);
      }
      if (query.cursor) {
        params.push(query.cursor.startedAt, query.cursor.id);
        const started = params.length - 1;
        const id = params.length;
        conditions.push(
          `(started_at < $${started} OR (started_at = $${started} AND id < $${id}))`,
        );
      }
      params.push(query.limit);

      const result = await pool.query<{
        id: string;
        flow_id: string;
        status: string;
        started_at: Date;
        finished_at: Date;
        duration_ms: number;
        error: string | null;
      }>(
        `SELECT id, flow_id, status, started_at, finished_at, duration_ms, error
         FROM runs
         WHERE ${conditions.join(" AND ")}
         ORDER BY started_at DESC, id DESC
         LIMIT $${params.length}`,
        params,
      );

      return result.rows.map((row) => ({
        id: row.id,
        flowId: row.flow_id,
        status: runStatusSchema.parse(row.status),
        startedAt: row.started_at,
        finishedAt: row.finished_at,
        durationMs: row.duration_ms,
        error: row.error,
      }));
    },

    async stats(flowId: string): Promise<RunStatsRow> {
      const result = await pool.query<{
        total: number | string;
        success: number | string;
        failed: number | string;
        filtered: number | string;
        avg_duration_ms: number | string | null;
        last_run_at: Date | null;
      }>(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE status = 'success')::int AS success,
           count(*) FILTER (WHERE status = 'failed')::int AS failed,
           count(*) FILTER (WHERE status = 'filtered')::int AS filtered,
           avg(duration_ms)::float8 AS avg_duration_ms,
           max(started_at) AS last_run_at
         FROM runs
         WHERE flow_id = $1`,
        [flowId],
      );
      const row = result.rows[0];
      return {
        total: asCount(row?.total),
        success: asCount(row?.success),
        failed: asCount(row?.failed),
        filtered: asCount(row?.filtered),
        avgDurationMs: row?.avg_duration_ms == null ? null : asCount(row.avg_duration_ms),
        lastRunAt: row?.last_run_at ?? null,
      };
    },

    /** One query for the newest run of each flow. Uses runs_flow_started_idx. */
    async latestStatusByFlowIds(flowIds: string[]): Promise<Map<string, RunStatus>> {
      const statuses = new Map<string, RunStatus>();
      if (flowIds.length === 0) {
        return statuses;
      }

      const result = await pool.query<{ flow_id: string; status: string }>(
        `SELECT DISTINCT ON (flow_id) flow_id, status
         FROM runs
         WHERE flow_id = ANY($1::text[])
         ORDER BY flow_id, started_at DESC, id DESC`,
        [flowIds],
      );
      for (const row of result.rows) {
        statuses.set(row.flow_id, runStatusSchema.parse(row.status));
      }
      return statuses;
    },

    async countByFlowId(flowId: string): Promise<number> {
      const result = await pool.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM runs WHERE flow_id = $1",
        [flowId],
      );
      return Number(result.rows[0]?.count ?? 0);
    },

    async deleteByFlowId(flowId: string): Promise<void> {
      await pool.query("DELETE FROM runs WHERE flow_id = $1", [flowId]);
    },
  };
}

export type RunRepository = ReturnType<typeof createRunRepository>;

async function withTransaction(
  pool: Pool,
  work: (client: PoolClient) => Promise<void>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await work(client);
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The original failure is the one to report.
    }
    throw error;
  } finally {
    client.release();
  }
}

function jsonbRequired(value: unknown): string {
  const serialized = JSON.stringify(value);
  return serialized === undefined ? "null" : serialized;
}

function asCount(value: number | string | null | undefined): number {
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "string" && value.length > 0) {
    return Number(value);
  }
  return 0;
}

function jsonbOptional(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return JSON.stringify(value);
}
