import Fastify from "fastify";
import type pg from "pg";
import { type Role } from "@ciid/contracts";
declare module "@fastify/jwt" {
    interface FastifyJWT {
        payload: {
            sub: string;
            tenantId: string;
            role: Role;
        };
        user: {
            sub: string;
            tenantId: string;
            role: Role;
        };
    }
}
export interface AppDeps {
    pool: pg.Pool;
    jwtSecret: string;
}
export declare function buildApp({ pool, jwtSecret }: AppDeps): Fastify.FastifyInstance<import("http").Server<typeof import("http").IncomingMessage, typeof import("http").ServerResponse>, import("http").IncomingMessage, import("http").ServerResponse<import("http").IncomingMessage>, Fastify.FastifyBaseLogger, Fastify.FastifyTypeProviderDefault> & PromiseLike<Fastify.FastifyInstance<import("http").Server<typeof import("http").IncomingMessage, typeof import("http").ServerResponse>, import("http").IncomingMessage, import("http").ServerResponse<import("http").IncomingMessage>, Fastify.FastifyBaseLogger, Fastify.FastifyTypeProviderDefault>>;
