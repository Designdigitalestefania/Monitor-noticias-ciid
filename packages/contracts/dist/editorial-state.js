import { z } from "zod";
export const EditorialStateSchema = z.enum([
    "RECEIVED", "NORMALIZING", "CLASSIFYING", "TRIAGE", "INVESTIGATING", "VERIFYING",
    "HUMAN_REVIEW", "CHANGES", "EDITORIAL_DRAFT", "APPROVED", "REJECTED",
    "SCHEDULED", "PUBLISHED", "UPDATE_REQUIRED", "ARCHIVED",
]);
// Transiciones permitidas. Nada pasa de RECEIVED a PUBLISHED.
export const TRANSITIONS = {
    RECEIVED: ["NORMALIZING"],
    NORMALIZING: ["CLASSIFYING"],
    CLASSIFYING: ["TRIAGE"],
    TRIAGE: ["INVESTIGATING"],
    INVESTIGATING: ["VERIFYING"],
    VERIFYING: ["HUMAN_REVIEW"],
    HUMAN_REVIEW: ["APPROVED", "CHANGES", "REJECTED"],
    CHANGES: ["EDITORIAL_DRAFT"],
    EDITORIAL_DRAFT: ["HUMAN_REVIEW"],
    APPROVED: ["SCHEDULED"],
    SCHEDULED: ["PUBLISHED"],
    PUBLISHED: ["UPDATE_REQUIRED", "ARCHIVED"],
    UPDATE_REQUIRED: ["INVESTIGATING"],
    REJECTED: ["ARCHIVED"],
    ARCHIVED: [],
};
// Estados que solo una persona con facultad editorial puede provocar.
export const HUMAN_ONLY_TARGETS = [
    "APPROVED", "REJECTED", "CHANGES", "SCHEDULED", "PUBLISHED",
];
export const canTransition = (from, to) => TRANSITIONS[from].includes(to);
