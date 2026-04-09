/**
 * Shared pg Pool configuration (SSL, connection string cleanup).
 * Used by db/index.ts and migrate.ts so CLI and apps behave the same.
 */

import type { PoolConfig } from 'pg';
import * as fs from 'fs';

export type SSLMode = 'disable' | 'require' | 'verify-ca' | 'verify-full';

export interface PgEnvConfig {
  connectionString: string;
  sslMode: SSLMode;
  caCert?: string;
}

/**
 * When PG_SSLMODE is unset: SSL off for local Postgres, on for remote hosts (e.g. DigitalOcean).
 */
function inferSslMode(rawConnectionString: string): SSLMode {
  try {
    const normalized = rawConnectionString.replace(/^postgres(ql)?:/i, 'http:');
    const host = new URL(normalized).hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return 'disable';
    }
  } catch {
    /* ignore parse errors, fall through */
  }
  return 'require';
}

function resolveSslMode(rawConnectionString: string): SSLMode {
  const explicit = process.env.PG_SSLMODE;
  if (
    explicit === 'disable' ||
    explicit === 'require' ||
    explicit === 'verify-ca' ||
    explicit === 'verify-full'
  ) {
    return explicit;
  }
  return inferSslMode(rawConnectionString);
}

/**
 * Load Postgres configuration from environment variables.
 * Prefers DATABASE_PRIVATE_URL (VPC) over DATABASE_URL (public) for trusted sources.
 */
export function loadPgEnvConfig(): PgEnvConfig {
  const rawConnectionString = process.env.DATABASE_PRIVATE_URL || process.env.DATABASE_URL;
  if (!rawConnectionString) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  // Strip sslmode from connection string — we configure SSL separately
  const connectionString = rawConnectionString.replace(/[?&]sslmode=\w+/g, '').replace(/\?$/, '');

  return {
    connectionString,
    sslMode: resolveSslMode(rawConnectionString),
    caCert: process.env.PG_CA_CERT,
  };
}

function processCACert(caCert: string | undefined): string | undefined {
  if (!caCert) return undefined;

  if (caCert.includes('-----BEGIN')) {
    return caCert;
  }

  try {
    return fs.readFileSync(caCert, 'utf-8');
  } catch {
    console.warn(`Failed to read CA cert file: ${caCert}`);
    return undefined;
  }
}

/**
 * Build pool configuration with TLS support.
 * Pass `envConfig` when you already called `loadPgEnvConfig()` (avoids parsing env twice).
 */
export function buildPoolConfig(overrides: Partial<PoolConfig> = {}, envConfig?: PgEnvConfig): PoolConfig {
  const resolved = envConfig ?? loadPgEnvConfig();

  const config: PoolConfig = {
    connectionString: resolved.connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ...overrides,
  };

  if (resolved.sslMode !== 'disable') {
    const caCert = processCACert(resolved.caCert);

    if (caCert) {
      config.ssl = {
        ca: caCert,
        rejectUnauthorized: resolved.sslMode === 'verify-full' || resolved.sslMode === 'verify-ca',
      };
    } else {
      config.ssl = {
        rejectUnauthorized: false,
      };
    }
  }

  return config;
}
