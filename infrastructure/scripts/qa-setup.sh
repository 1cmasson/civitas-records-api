#!/usr/bin/env bash
set -euo pipefail

# QA Environment Setup Script
# Starts QA Docker services, runs migrations, and seeds baseline data

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "🧪 Civitas Records - QA Environment Setup"
echo "==========================================="
echo ""

# Check for .env.qa
if [ ! -f "$PROJECT_ROOT/.env.qa" ]; then
  echo "⚠️  .env.qa not found. Copying from .env.qa.example..."
  if [ -f "$PROJECT_ROOT/.env.qa.example" ]; then
    cp "$PROJECT_ROOT/.env.qa.example" "$PROJECT_ROOT/.env.qa"
    echo "📝 Please edit .env.qa with your API keys before running tests."
    echo ""
  else
    echo "❌ .env.qa.example not found either. Please create .env.qa manually."
    exit 1
  fi
fi

# Load QA env vars
set -a
source "$PROJECT_ROOT/.env.qa"
set +a

echo "1️⃣  Starting QA Docker services..."
docker compose -f "$PROJECT_ROOT/docker-compose.qa.yml" up -d --wait

echo ""
echo "2️⃣  Waiting for PostgreSQL to be ready..."
for i in $(seq 1 30); do
  if docker exec civitas-postgres-qa pg_isready -U civitas -d civitas_qa > /dev/null 2>&1; then
    echo "   ✅ PostgreSQL is ready"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "   ❌ PostgreSQL failed to start"
    exit 1
  fi
  sleep 1
done

echo ""
echo "3️⃣  Waiting for Redis to be ready..."
for i in $(seq 1 15); do
  if docker exec civitas-redis-qa redis-cli ping > /dev/null 2>&1; then
    echo "   ✅ Redis is ready"
    break
  fi
  if [ "$i" -eq 15 ]; then
    echo "   ❌ Redis failed to start"
    exit 1
  fi
  sleep 1
done

echo ""
echo "4️⃣  Running database migrations..."
cd "$PROJECT_ROOT"
DATABASE_URL="$DATABASE_URL" pnpm --filter @civitas/db migrate
echo "   ✅ Migrations complete"

echo ""
echo "5️⃣  Seeding baseline data..."
docker exec civitas-postgres-qa psql -U civitas -d civitas_qa -c "
  INSERT INTO regions (id, name, region_type, population)
  VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'Florida',
    'state',
    22244823
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO regions (id, name, region_type, parent_id, population)
  VALUES (
    'a0000000-0000-0000-0000-000000000002',
    'Miami-Dade County',
    'county',
    'a0000000-0000-0000-0000-000000000001',
    2701767
  )
  ON CONFLICT DO NOTHING;
" 2>/dev/null || echo "   ⚠️  Seed data may already exist (OK)"
echo "   ✅ Baseline data seeded"

echo ""
echo "==========================================="
echo "✅ QA Environment is ready!"
echo ""
echo "   PostgreSQL: localhost:5433 (civitas_qa)"
echo "   Redis:      localhost:6380"
echo ""
echo "   Run tests:  pnpm --filter @civitas/researcher test"
echo "==========================================="
