import pg from "pg";

export const createPool = (connectionString: string) => new pg.Pool({ connectionString });

/**
 * Ejecuta fn dentro de una transacción con el tenant activo fijado para RLS.
 * El tenantId SIEMPRE viene de la sesión validada en servidor, nunca del cliente.
 */
export async function withTenant<T>(
  pool: pg.Pool,
  tenantId: string,
  fn: (c: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
