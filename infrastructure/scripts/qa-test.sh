#!/usr/bin/env bash
set -euo pipefail

# QA Test Runner
# Ensures QA environment is up, then runs integration tests

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "🧪 Civitas Records - QA Test Runner"
echo "====================================="
echo ""

# Check if QA services are running
if ! docker exec civitas-postgres-qa pg_isready -U civitas -d civitas_qa > /dev/null 2>&1; then
  echo "QA environment not running. Starting..."
  bash "$SCRIPT_DIR/qa-setup.sh"
  echo ""
fi

# Load QA env vars
set -a
source "$PROJECT_ROOT/.env.qa"
set +a

echo "Running integration tests..."
echo ""

cd "$PROJECT_ROOT"
DATABASE_URL="$DATABASE_URL" pnpm --filter @civitas/researcher test

echo ""
echo "====================================="

# Optionally tear down
if [ "${QA_TEARDOWN:-false}" = "true" ]; then
  echo ""
  echo "Tearing down QA environment..."
  docker compose -f "$PROJECT_ROOT/docker-compose.qa.yml" down -v
  echo "✅ QA environment torn down"
fi
