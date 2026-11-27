import { z } from "zod";
import { runStatusSchema } from "./runs";

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.record(z.string(), z.unknown()),
  }),
});

export const webhookAcceptedResponseSchema = z.object({
  runId: z.string().min(1),
  status: runStatusSchema,
});

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

/** 200 body of POST /api/mock/receiver. The route echoes the JSON it received. */
export const mockReceiverEchoSchema = jsonValueSchema;

export type ApiError = z.infer<typeof apiErrorSchema>;
export type WebhookAcceptedResponse = z.infer<
  typeof webhookAcceptedResponseSchema
>;
