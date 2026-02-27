/**
 * Seed Data Sources
 *
 * Registers known data sources (e.g. voterfocus.com) into the data_sources table.
 * Run with: pnpm seed:sources
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { dataSources } from './schema/sources.js';

const sources = [
  {
    name: 'VoterFocus - City of Miami',
    description:
      'Municipal campaign finance portal for City of Miami. Browse candidates and view contribution/expenditure reports. ' +
      'URL pattern: https://www.voterfocus.com/CampaignFinance/candidate_pr.php?c=cityofmiami&election=YYYYMMDD ' +
      'Use ?Yr= parameter to select election year. Data rendered as server-side HTML tables.',
    sourceType: 'government',
    dataCategory: 'campaign_finance',
    coverageScope: 'municipal',
    baseUrl: 'https://www.voterfocus.com/CampaignFinance/',
    accessMethod: 'browser' as const,
    requiresAuth: false,
    status: 'active',
    reliabilityScore: '0.90',
    notes: 'Covers City of Miami municipal elections. Playwright can scrape HTML tables directly.',
  },
];

async function seedSources() {
  const connectionString = process.env['DATABASE_URL'];

  if (!connectionString) {
    console.error('❌ DATABASE_URL environment variable is required');
    process.exit(1);
  }

  console.log('🌱 Seeding data sources...');

  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);

  try {
    for (const source of sources) {
      // Upsert: skip if a source with the same name already exists
      const existing = await db
        .select({ id: dataSources.id })
        .from(dataSources)
        .where(eq(dataSources.name, source.name))
        .limit(1);

      if (existing.length > 0) {
        console.log(`  ⏭ Already exists: ${source.name}`);
        continue;
      }

      await db.insert(dataSources).values(source);
      console.log(`  + ${source.name}`);
    }

    console.log('✅ Data sources seeded successfully');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

seedSources();
