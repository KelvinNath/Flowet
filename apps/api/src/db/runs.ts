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

function jsonbOptional(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return JSON.stringify(value);
}
