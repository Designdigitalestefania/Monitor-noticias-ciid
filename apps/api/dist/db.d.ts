import pg from "pg";
export declare const createPool: (connectionString: string) => import("pg").Pool;
/**
 * Ejecuta fn dentro de una transacción con el tenant activo fijado para RLS.
 * El tenantId SIEMPRE viene de la sesión validada en servidor, nunca del cliente.
 */
export declare function withTenant<T>(pool: pg.Pool, tenantId: string, fn: (c: pg.PoolClient) => Promise<T>): Promise<T>;
