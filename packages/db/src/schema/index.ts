/**
 * Database Schema Index
 * Re-exports all schema tables
 */

// Core tables
export * from './regions.js';
export * from './sources.js';
export * from './documents.js';

// Entity tables
export * from './people.js';
export * from './organizations.js';

// Domain tables
export * from './elections.js';
export * from './budgets.js';
export * from './contracts.js';
export * from './employment.js';
export * from './meetings.js';

// Relationship & analysis tables
export * from './relationships.js';
export * from './anomalies.js';
