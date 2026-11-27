import { z } from "zod";
import { runStatusSchema } from "./runs";
import { stepSchema } from "./steps";

export const flowNameSchema = z
  .string()
  .min(3, "Name must be at least 3 characters")
  .max(80);

// The published create example always sends enabled. No default is defined.
export const createFlowRequestSchema = z.object({
  name: flowNameSchema,
  description: z.string().optional(),
  enabled: z.boolean(),
  steps: z.array(stepSchema).min(1).max(5),
});

export const flowDescriptionSchema = z.string().nullable();
export const flowEnabledSchema = z.boolean();
export const flowStepsSchema = z.array(stepSchema).min(1).max(5);

export const updateFlowRequestSchema = z
  .object({
    name: flowNameSchema.optional(),
    description: flowDescriptionSchema.optional(),
    enabled: flowEnabledSchema.optional(),
    steps: flowStepsSchema.optional(),
  })
  .strict();

export const storedFlowSchema = z.object({
  name: flowNameSchema,
  description: flowDescriptionSchema,
  enabled: flowEnabledSchema,
  steps: flowStepsSchema,
  webhookSecret: z.string().min(1),
});

export const flowDetailSchema = z.object({
  id: z.string().min(1),
  name: flowNameSchema,
  description: z.string().nullable(),
  enabled: z.boolean(),
  steps: z.array(stepSchema).min(1).max(5),
  webhookSecret: z.string().min(1),
});

// List responses omit steps and webhookSecret.
export const flowListItemSchema = z.object({
  id: z.string().min(1),
  name: flowNameSchema,
  description: z.string().nullable(),
  enabled: z.boolean(),
  latestRunStatus: runStatusSchema.nullable(),
});

export const flowListResponseSchema = z.object({
  flows: z.array(flowListItemSchema),
});

export type StoredFlow = z.infer<typeof storedFlowSchema>;
export type CreateFlowRequest = z.infer<typeof createFlowRequestSchema>;
export type UpdateFlowRequest = z.infer<typeof updateFlowRequestSchema>;
export type FlowDetail = z.infer<typeof flowDetailSchema>;
export type FlowListItem = z.infer<typeof flowListItemSchema>;
export type FlowListResponse = z.infer<typeof flowListResponseSchema>;
