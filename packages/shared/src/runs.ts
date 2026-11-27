import { z } from "zod";
import { stepTypeSchema } from "./steps";

export const runStatusSchema = z.enum(["success", "filtered", "failed"]);
export const stepStatusSchema = z.enum(["success", "failed", "skipped"]);

export const stepRecordSchema = z.object({
  position: z.number().int().nonnegative(),
  type: stepTypeSchema,
  status: stepStatusSchema,
  input: z.unknown(),
  output: z.unknown(),
  error: z.string().nullable(),
  durationMs: z.number().int().nonnegative(),
});

export const runSchema = z.object({
  id: z.string().min(1),
  flowId: z.string().min(1),
  status: runStatusSchema,
  payload: z.unknown(),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
  durationMs: z.number().int().nonnegative(),
  error: z.string().nullable(),
  steps: z.array(stepRecordSchema),
});

export const runSummarySchema = runSchema.omit({
  payload: true,
  steps: true,
});

export const runListResponseSchema = z.object({
  items: z.array(runSummarySchema),
  nextCursor: z.string().nullable(),
});

export const flowStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  success: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  filtered: z.number().int().nonnegative(),
  avgDurationMs: z.number().nullable(),
  lastRunAt: z.string().datetime().nullable(),
});

export type RunStatus = z.infer<typeof runStatusSchema>;
export type StepStatus = z.infer<typeof stepStatusSchema>;
export type StepRecord = z.infer<typeof stepRecordSchema>;
export type Run = z.infer<typeof runSchema>;
export type RunSummary = z.infer<typeof runSummarySchema>;
export type RunListResponse = z.infer<typeof runListResponseSchema>;
export type FlowStats = z.infer<typeof flowStatsSchema>;
