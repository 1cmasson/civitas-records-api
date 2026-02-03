-- Civitas Records - Database Initialization
-- This script runs on first database creation

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- For fuzzy text search

-- Set timezone
SET timezone = 'UTC';

-- Grant privileges to civitas user
GRANT ALL PRIVILEGES ON DATABASE civitas_data TO civitas;
