import { randomBytes } from "node:crypto";
import {
  createFlowRequestSchema,
  updateFlowRequestSchema,
  type ApiError,
  type FlowDetail,
  type FlowListResponse,
} from "@flowlet/shared";
import type { FlowRecord, FlowRepository } from "../db/flows";
import type { RunRepository } from "../db/runs";
import {
  emptyPatchError,
  flowNotFoundError,
  validationError,
} from "../http/errors";

/** The brief requires a limit but does not set the number. */
export const flowListLimit = 100;

type Success<T> = { ok: true; value: T };
type Failure = { ok: false; status: 400 | 404; error: ApiError };

export function createFlowService(flows: FlowRepository, runs: RunRepository) {
  return {
    async create(body: unknown): Promise<Success<FlowDetail> | Failure> {
      const parsed = createFlowRequestSchema.safeParse(body);
      if (!parsed.success) {
        return { ok: false, status: 400, error: validationError(parsed.error) };
      }

      const record = await flows.insert({
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        enabled: parsed.data.enabled,
        steps: parsed.data.steps,
        webhookSecret: randomBytes(32).toString("hex"),
      });

      return { ok: true, value: toDetail(record) };
    },

    async list(): Promise<FlowListResponse> {
      const records = await flows.list(flowListLimit);
      const latest = await runs.latestStatusByFlowIds(records.map((record) => record.id));
      return {
        flows: records.map((record) => ({
          id: record.id,
          name: record.name,
          description: record.description,
          enabled: record.enabled,
          latestRunStatus: latest.get(record.id) ?? null,
        })),
      };
    },

    async get(id: string): Promise<Success<FlowDetail> | Failure> {
      const record = await flows.findById(id);
      if (!record) {
        return { ok: false, status: 404, error: flowNotFoundError() };
      }
      return { ok: true, value: toDetail(record) };
    },

    async update(
      id: string,
      body: unknown,
    ): Promise<Success<FlowDetail> | Failure> {
      const parsed = updateFlowRequestSchema.safeParse(body);
      if (!parsed.success) {
        return { ok: false, status: 400, error: validationError(parsed.error) };
      }
      if (Object.keys(parsed.data).length === 0) {
        return { ok: false, status: 400, error: emptyPatchError() };
      }

      const updated = await flows.update(id, parsed.data);
      if (!updated) {
        return { ok: false, status: 404, error: flowNotFoundError() };
      }

      const record = await flows.findById(id);
      if (!record) {
        return { ok: false, status: 404, error: flowNotFoundError() };
      }
      return { ok: true, value: toDetail(record) };
    },

    async delete(id: string): Promise<Success<null> | Failure> {
      const deleted = await flows.delete(id);
      if (!deleted) {
        return { ok: false, status: 404, error: flowNotFoundError() };
      }
      return { ok: true, value: null };
    },
  };
}

function toDetail(record: FlowRecord): FlowDetail {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    enabled: record.enabled,
    steps: record.steps,
    webhookSecret: record.webhookSecret,
  };
}

export type FlowService = ReturnType<typeof createFlowService>;
