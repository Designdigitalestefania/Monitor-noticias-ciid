import { z } from "zod";
export declare const RoleSchema: z.ZodEnum<["admin", "editor", "journalist", "reviewer", "system"]>;
export type Role = z.infer<typeof RoleSchema>;
export declare const PermissionSchema: z.ZodEnum<["materials.read", "materials.create", "sources.manage", "cases.manage", "claims.review", "editorial.approve", "reports.export", "users.manage", "publications.execute"]>;
export type Permission = z.infer<typeof PermissionSchema>;
export declare const ROLE_PERMISSIONS: Record<Role, readonly Permission[]>;
export declare const can: (role: Role, perm: Permission) => boolean;
