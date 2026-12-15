import { describe, it, expect } from "vitest";
import { canTransition, can, AgentOutputSchema } from "./index.js";
describe("máquina de estados", () => {
    it("RECEIVED no puede pasar directo a PUBLISHED", () => {
        expect(canTransition("RECEIVED", "PUBLISHED")).toBe(false);
    });
    it("HUMAN_REVIEW permite aprobar, cambios o rechazar", () => {
        expect(canTransition("HUMAN_REVIEW", "APPROVED")).toBe(true);
        expect(canTransition("HUMAN_REVIEW", "CHANGES")).toBe(true);
        expect(canTransition("HUMAN_REVIEW", "REJECTED")).toBe(true);
    });
});
describe("permisos", () => {
    it("solo editor aprueba y publica", () => {
        expect(can("editor", "editorial.approve")).toBe(true);
        for (const r of ["admin", "journalist", "reviewer", "system"]) {
            expect(can(r, "editorial.approve")).toBe(false);
            expect(can(r, "publications.execute")).toBe(false);
        }
    });
});
describe("contrato del agente", () => {
    it("rechaza salidas con requiresHumanReview=false", () => {
        const base = {
            taskId: crypto.randomUUID(), agentKey: "monitor-editorial", status: "completed",
            summary: "", findings: [], claims: [], evidenceReferences: [], warnings: [],
            agentVersion: "1.0.0", correlationId: crypto.randomUUID(),
        };
        expect(AgentOutputSchema.safeParse({ ...base, requiresHumanReview: true }).success).toBe(true);
        expect(AgentOutputSchema.safeParse({ ...base, requiresHumanReview: false }).success).toBe(false);
    });
});
