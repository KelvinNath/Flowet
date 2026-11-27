import { randomUUID } from "node:crypto";
import type { ApiError, WebhookAcceptedResponse } from "@flowlet/shared";
import type { FlowRepository } from "../db/flows";
import type { RunRepository } from "../db/runs";
import { executeSteps } from "../engine/execute";
import type { FetchLike } from "../engine/http";
import {
  flowDisabledError,
  flowNotFoundError,
  invalidJsonError,
  invalidSignatureError,
} from "../http/errors";
import { verifySignature } from "./signature";

type Success = { ok: true; value: WebhookAcceptedResponse };
type Failure = { ok: false; status: 400 | 401 | 404 | 409; error: ApiError };

export type WebhookOptions = {
  fetch?: FetchLike;
};

/**
 * Check order: unknown flow, signature, JSON, then the enabled flag.
 * Every rejected request returns before a run is inserted.
 */
export function createWebhookService(
  flows: FlowRepository,
  runs: RunRepository,
  options: WebhookOptions = {},
) {
  return {
    async receive(
      flowId: string,
      signatureHeader: string | undefined,
      body: Uint8Array,
    ): Promise<Success | Failure> {
      const flow = await flows.findById(flowId);
      if (!flow) {
        return { ok: false, status: 404, error: flowNotFoundError() };
      }
      if (!verifySignature(flow.webhookSecret, body, signatureHeader)) {
        return { ok: false, status: 401, error: invalidSignatureError() };
      }

      let payload: unknown;
      try {
        payload = JSON.parse(new TextDecoder().decode(body));
      } catch {
        return { ok: false, status: 400, error: invalidJsonError() };
      }
      if (!flow.enabled) {
        return { ok: false, status: 409, error: flowDisabledError() };
      }

      const startedAt = new Date();
      const execution = await executeSteps(flow.steps, payload, {
        fetch: options.fetch,
      });
      const runId = randomUUID();
      await runs.insert({
        id: runId,
        flowId: flow.id,
        status: execution.status,
        payload,
        startedAt,
        finishedAt: new Date(startedAt.getTime() + execution.durationMs),
        durationMs: execution.durationMs,
        error: execution.error,
        steps: execution.steps.map((step) => ({
          ...step,
          id: randomUUID(),
        })),
      });

      return { ok: true, value: { runId, status: execution.status } };
    },
  };
}
