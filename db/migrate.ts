/**
 * Migration Runner
 *
 * Run with: npm run migrate --workspace=db
 *
 * This script applies pending migrations to the database.
 */

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { existsSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { loadPgEnvConfig, buildPoolConfig } from './pg-pool-config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultMigrationsFolder = join(__dirname, 'migrations');

async function runMigrations() {
  console.log('=== Migration Runner Starting ===');
  console.log('NODE_ENV:', process.env.NODE_ENV);
  console.log('Working directory:', process.cwd());

  let pgEnv: ReturnType<typeof loadPgEnvConfig>;
  try {
    pgEnv = loadPgEnvConfig();
  } catch {
    console.error('ERROR: DATABASE_URL environment variable is required');
    console.error('Available env vars:', Object.keys(process.env).filter(k => k.includes('DATABASE') || k.includes('DB')).join(', '));
    process.exit(1);
  }

  const rawForLog =
    process.env.DATABASE_PRIVATE_URL || process.env.DATABASE_URL || pgEnv.connectionString;
  console.log('Using connection:', rawForLog.replace(/:[^:@]+@/, ':****@'));
  console.log('PG SSL mode:', pgEnv.sslMode);

  // Resolve next to this file so it works from repo root (/app in Docker) and from the db workspace cwd
  const migrationsFolder = process.env.MIGRATIONS_FOLDER || defaultMigrationsFolder;
  console.log('Migrations folder:', migrationsFolder);

  if (!existsSync(migrationsFolder)) {
    console.error('ERROR: Migrations folder does not exist:', migrationsFolder);
    console.log('Directory contents of db package:', existsSync(__dirname) ? readdirSync(__dirname).join(', ') : 'N/A');
    process.exit(1);
  }

  const migrationFiles = readdirSync(migrationsFolder);
  console.log('Migration files found:', migrationFiles.join(', '));

  console.log('Connecting to database...');
  console.log('Connection (cleaned):', pgEnv.connectionString.replace(/:[^:@]+@/, ':****@'));

  const pool = new Pool(buildPoolConfig({ max: 1 }, pgEnv));

  // Test connection first
  try {
    const client = await pool.connect();
    console.log('Database connection successful');
    client.release();
  } catch (connErr) {
    console.error('ERROR: Failed to connect to database:', connErr);
    process.exit(1);
  }

  const db = drizzle(pool);

  console.log('Running migrations...');

  try {
    await migrate(db, { migrationsFolder });
    console.log('=== Migrations completed successfully! ===');
  } catch (error) {
    console.error('ERROR: Migration failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigrations();
