import { z } from "zod";

export const stepTypeSchema = z.enum([
  "filter",
  "transform",
  "http_request",
]);

export const filterOperatorSchema = z.enum([
  "eq",
  "neq",
  "gt",
  "lt",
  "contains",
]);

export const httpMethodSchema = z.enum(["POST", "PUT"]);

export const filterStepSchema = z.object({
  type: z.literal("filter"),
  field: z.string().min(1),
  operator: filterOperatorSchema,
  value: z.unknown(),
});

export const transformStepSchema = z.object({
  type: z.literal("transform"),
  mapping: z.record(z.string(), z.string()),
});

export const httpRequestStepSchema = z.object({
  type: z.literal("http_request"),
  url: z.string().url(),
  method: httpMethodSchema,
});

export const stepSchema = z.discriminatedUnion("type", [
  filterStepSchema,
  transformStepSchema,
  httpRequestStepSchema,
]);

export type StepType = z.infer<typeof stepTypeSchema>;
export type FilterOperator = z.infer<typeof filterOperatorSchema>;
export type HttpMethod = z.infer<typeof httpMethodSchema>;
export type FilterStep = z.infer<typeof filterStepSchema>;
export type TransformStep = z.infer<typeof transformStepSchema>;
export type HttpRequestStep = z.infer<typeof httpRequestStepSchema>;
export type Step = z.infer<typeof stepSchema>;
