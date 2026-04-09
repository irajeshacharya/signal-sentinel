#!/usr/bin/env bash
# Create Sentinel Kafka topics on the local docker-compose broker (see docker-compose.kafka-local.yml).
# Runs kafka-topics inside the kafka container so bootstrap localhost:9092 matches the broker.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_FILE="$ROOT/docker-compose.kafka-local.yml"
BOOTSTRAP="localhost:9092"
TOPICS=(
  "signals.raw.v1"
  "signals.ai.jobs.v1"
  "signals.dlq.v1"
)

cd "$ROOT"

if ! docker compose -f "$COMPOSE_FILE" exec -T kafka sh -c true 2>/dev/null; then
  echo "Kafka container is not running. Start it with: npm run kafka:local" >&2
  exit 1
fi

echo "Waiting for Kafka broker at ${BOOTSTRAP} (inside container)..."
for _ in $(seq 1 60); do
  if docker compose -f "$COMPOSE_FILE" exec -T kafka kafka-broker-api-versions \
    --bootstrap-server "$BOOTSTRAP" &>/dev/null; then
    break
  fi
  sleep 2
done

if ! docker compose -f "$COMPOSE_FILE" exec -T kafka kafka-broker-api-versions \
  --bootstrap-server "$BOOTSTRAP" &>/dev/null; then
  echo "Kafka did not become ready in time." >&2
  exit 1
fi

for topic in "${TOPICS[@]}"; do
  docker compose -f "$COMPOSE_FILE" exec -T kafka kafka-topics \
    --create --if-not-exists \
    --bootstrap-server "$BOOTSTRAP" \
    --topic "$topic" \
    --partitions 3 \
    --replication-factor 1
  echo "Topic ok: $topic"
done

echo "Kafka topics ready."
