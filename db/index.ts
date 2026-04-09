/**
 * Database Connection - Drizzle ORM with TLS support
 *
 * Environment variables:
 * - DATABASE_URL: Postgres connection string
 * - PG_SSLMODE: disable|require|verify-ca|verify-full (optional; inferred from host if unset)
 * - PG_CA_CERT: CA certificate (PEM string or file path)
 */

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';
import { buildPoolConfig } from './pg-pool-config.js';

export * from './schema.js';

// Create connection pool
const pool = new Pool(buildPoolConfig());

// Create Drizzle instance
export const db = drizzle(pool, { schema });

// Export pool for cleanup
export { pool };

/**
 * Close the database connection pool.
 * Call this when shutting down the application.
 */
export async function closeDb(): Promise<void> {
  await pool.end();
}

/**
 * Health check - verifies database connectivity
 */
export async function checkDbHealth(): Promise<boolean> {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    return true;
  } catch (error) {
    console.error('Database health check failed:', error);
    return false;
  }
}
