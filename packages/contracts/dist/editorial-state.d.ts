import { z } from "zod";
export declare const EditorialStateSchema: z.ZodEnum<["RECEIVED", "NORMALIZING", "CLASSIFYING", "TRIAGE", "INVESTIGATING", "VERIFYING", "HUMAN_REVIEW", "CHANGES", "EDITORIAL_DRAFT", "APPROVED", "REJECTED", "SCHEDULED", "PUBLISHED", "UPDATE_REQUIRED", "ARCHIVED"]>;
export type EditorialState = z.infer<typeof EditorialStateSchema>;
export declare const TRANSITIONS: Record<EditorialState, readonly EditorialState[]>;
export declare const HUMAN_ONLY_TARGETS: readonly EditorialState[];
export declare const canTransition: (from: EditorialState, to: EditorialState) => boolean;
