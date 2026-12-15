import { z } from "zod";

export const AgentKeySchema = z.enum(["monitor-editorial", "radar-legislativo"]);

export const AgentInputSchema = z.object({
  taskId: z.string().uuid(),
  tenantId: z.string().min(1),          // se VALIDA en servidor contra la sesión
  caseFileId: z.string().uuid().optional(),
  agentKey: AgentKeySchema,
  sourceIds: z.array(z.string().uuid()).default([]),
  inputReferences: z.array(z.string().uuid()).default([]),
  requestedOperation: z.string().min(1),
  correlationId: z.string().uuid(),
  requestedBy: z.string().min(1),
});
export type AgentInput = z.infer<typeof AgentInputSchema>;

export const RunStatusSchema = z.enum(["queued", "running", "completed", "failed", "cancelled", "needs_review"]);

export const AgentOutputSchema = z.object({
  taskId: z.string().uuid(),
  agentKey: AgentKeySchema,
  status: RunStatusSchema,
  summary: z.string(),
  findings: z.array(z.unknown()),
  claims: z.array(z.unknown()),
  evidenceReferences: z.array(z.string().uuid()),
  warnings: z.array(z.string()),
  // Ningún agente aprueba ni publica: siempre true.
  requiresHumanReview: z.literal(true),
  agentVersion: z.string(),
  correlationId: z.string().uuid(),
});
export type AgentOutput = z.infer<typeof AgentOutputSchema>;
