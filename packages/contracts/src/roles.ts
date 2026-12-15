import { z } from "zod";

export const RoleSchema = z.enum(["admin", "editor", "journalist", "reviewer", "system"]);
export type Role = z.infer<typeof RoleSchema>;

export const PermissionSchema = z.enum([
  "materials.read", "materials.create", "sources.manage", "cases.manage",
  "claims.review", "editorial.approve", "reports.export", "users.manage",
  "publications.execute",
]);
export type Permission = z.infer<typeof PermissionSchema>;

// Solo `editor` tiene facultad editorial (aprobar/publicar).
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ["users.manage", "sources.manage", "materials.read", "reports.export"],
  editor: ["materials.read", "cases.manage", "claims.review", "editorial.approve", "publications.execute"],
  journalist: ["materials.read", "materials.create", "cases.manage"],
  reviewer: ["materials.read", "claims.review"],
  system: ["materials.read", "materials.create"],
};

export const can = (role: Role, perm: Permission): boolean =>
  ROLE_PERMISSIONS[role].includes(perm);
