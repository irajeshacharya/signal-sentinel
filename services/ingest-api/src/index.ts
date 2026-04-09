/**
 * Ingest API - Entry Point
 *
 * HTTP service that:
 * - Validates API keys
 * - Normalizes events
 * - Publishes to Kafka
 */

import { buildServer } from './server.js';
import { initKafkaProducer, disconnectKafkaProducer } from './lib/kafka.js';
import { closeDb } from '@signals/db';

const PORT = parseInt(process.env.INGEST_API_PORT ?? '3000', 10);
const HOST = process.env.INGEST_API_HOST ?? '0.0.0.0';

async function main(): Promise<void> {
  console.log('Starting ingest-api...');

  try {
    await initKafkaProducer();
  } catch (err) {
    const brokers =
      process.env.KAFKA_PRIVATE_BROKERS || process.env.KAFKA_BROKERS || 'localhost:9092';
    console.error(
      `Kafka connection failed (bootstrap: ${brokers}). ` +
        'Nothing is listening there, or KAFKA_BROKERS is wrong. ' +
        'On the host: `npm run kafka:local` (Docker) then retry. ' +
        'In Dev Container: ensure kafka profile is up and use `kafka:9092` (see scripts/start-dev.sh).',
    );
    console.error(err);
    process.exit(1);
  }

  // Build and start server
  const server = await buildServer();

  try {
    await server.listen({ port: PORT, host: HOST });
    console.log(`Ingest API listening on ${HOST}:${PORT}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    console.log(`\nReceived ${signal}, shutting down gracefully...`);

    try {
      await server.close();
      await disconnectKafkaProducer();
      await closeDb();
      console.log('Shutdown complete');
      process.exit(0);
    } catch (err) {
      console.error('Error during shutdown:', err);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
