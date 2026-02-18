-- Civitas Records - QA Database Initialization
-- This script runs on first database creation for QA environment

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- For fuzzy text search

-- Set timezone
SET timezone = 'UTC';

-- Grant privileges to civitas user
GRANT ALL PRIVILEGES ON DATABASE civitas_qa TO civitas;
