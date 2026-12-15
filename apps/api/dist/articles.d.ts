import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { Permission } from "@ciid/contracts";
type Guard = (perm: Permission) => (req: any, reply: any) => Promise<unknown>;
export declare function registerArticles(app: FastifyInstance, pool: pg.Pool, guard: Guard): void;
export {};
