/**
 * Seed South East Florida Regions
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { regions } from './schema/regions.js';

interface RegionSeed {
  name: string;
  regionType: string;
  isoCode?: string;
  population?: number;
  children?: RegionSeed[];
}

const seedData: RegionSeed = {
  name: 'United States',
  regionType: 'country',
  isoCode: 'US',
  children: [
    {
      name: 'Florida',
      regionType: 'state',
      isoCode: 'US-FL',
      population: 22610726,
      children: [
        // Miami-Dade County
        {
          name: 'Miami-Dade County',
          regionType: 'county',
          population: 2701767,
          children: [
            { name: 'Miami', regionType: 'city', population: 442241 },
            { name: 'Miami Beach', regionType: 'city', population: 82890 },
            { name: 'Hialeah', regionType: 'city', population: 223109 },
            { name: 'Coral Gables', regionType: 'city', population: 49700 },
            { name: 'Homestead', regionType: 'city', population: 80000 },
            { name: 'North Miami', regionType: 'city', population: 62822 },
            { name: 'North Miami Beach', regionType: 'city', population: 44628 },
            { name: 'Doral', regionType: 'city', population: 74259 },
            { name: 'Miami Gardens', regionType: 'city', population: 111378 },
            { name: 'Aventura', regionType: 'city', population: 40242 },
            { name: 'Sunny Isles Beach', regionType: 'city', population: 23000 },
            { name: 'Key Biscayne', regionType: 'city', population: 14302 },
            { name: 'South Miami', regionType: 'city', population: 13697 },
            { name: 'Pinecrest', regionType: 'city', population: 19055 },
            { name: 'Cutler Bay', regionType: 'city', population: 46200 },
            { name: 'Miami Lakes', regionType: 'city', population: 31523 },
            { name: 'Miami Springs', regionType: 'city', population: 14524 },
            { name: 'Bal Harbour', regionType: 'city', population: 2980 },
            { name: 'Surfside', regionType: 'city', population: 6000 },
          ],
        },
        // Broward County
        {
          name: 'Broward County',
          regionType: 'county',
          population: 1944375,
          children: [
            { name: 'Fort Lauderdale', regionType: 'city', population: 182437 },
            { name: 'Hollywood', regionType: 'city', population: 153627 },
            { name: 'Pembroke Pines', regionType: 'city', population: 171178 },
            { name: 'Miramar', regionType: 'city', population: 134721 },
            { name: 'Coral Springs', regionType: 'city', population: 134394 },
            { name: 'Pompano Beach', regionType: 'city', population: 112046 },
            { name: 'Davie', regionType: 'city', population: 105691 },
            { name: 'Plantation', regionType: 'city', population: 94580 },
            { name: 'Sunrise', regionType: 'city', population: 97335 },
            { name: 'Deerfield Beach', regionType: 'city', population: 86859 },
            { name: 'Lauderhill', regionType: 'city', population: 74169 },
            { name: 'Weston', regionType: 'city', population: 70965 },
            { name: 'Tamarac', regionType: 'city', population: 71897 },
            { name: 'Margate', regionType: 'city', population: 58714 },
            { name: 'Coconut Creek', regionType: 'city', population: 60858 },
            { name: 'Hallandale Beach', regionType: 'city', population: 40702 },
            { name: 'Oakland Park', regionType: 'city', population: 46300 },
            { name: 'Parkland', regionType: 'city', population: 35308 },
            { name: 'Cooper City', regionType: 'city', population: 35529 },
            { name: 'Lauderdale Lakes', regionType: 'city', population: 36466 },
          ],
        },
        // Palm Beach County
        {
          name: 'Palm Beach County',
          regionType: 'county',
          population: 1492191,
          children: [
            { name: 'West Palm Beach', regionType: 'city', population: 117415 },
            { name: 'Boca Raton', regionType: 'city', population: 97422 },
            { name: 'Boynton Beach', regionType: 'city', population: 80380 },
            { name: 'Delray Beach', regionType: 'city', population: 69451 },
            { name: 'Palm Beach Gardens', regionType: 'city', population: 58786 },
            { name: 'Jupiter', regionType: 'city', population: 65791 },
            { name: 'Wellington', regionType: 'city', population: 68886 },
            { name: 'Lake Worth Beach', regionType: 'city', population: 42275 },
            { name: 'Riviera Beach', regionType: 'city', population: 37964 },
            { name: 'Royal Palm Beach', regionType: 'city', population: 42000 },
            { name: 'Greenacres', regionType: 'city', population: 41600 },
            { name: 'Palm Beach', regionType: 'city', population: 9300 },
            { name: 'Lantana', regionType: 'city', population: 12264 },
            { name: 'North Palm Beach', regionType: 'city', population: 13090 },
            { name: 'Palm Springs', regionType: 'city', population: 26000 },
            { name: 'Lake Park', regionType: 'city', population: 9100 },
            { name: 'Pahokee', regionType: 'city', population: 6094 },
            { name: 'Belle Glade', regionType: 'city', population: 21000 },
          ],
        },
      ],
    },
  ],
};

async function seedRegions() {
  const connectionString = process.env['DATABASE_URL'];
  
  if (!connectionString) {
    console.error('❌ DATABASE_URL environment variable is required');
    process.exit(1);
  }
  
  console.log('🌱 Seeding South East Florida regions...');
  
  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);
  
  try {
    // Clear existing regions (optional - remove in production)
    console.log('  Clearing existing regions...');
    await db.delete(regions);
    
    // Seed recursively
    await seedRegionTree(db, seedData, null);
    
    // Count results
    const count = await db.select().from(regions);
    console.log(`✅ Seeded ${count.length} regions successfully`);
    
    // Print summary
    const counties = count.filter(r => r['regionType'] === 'county');
    const cities = count.filter(r => r['regionType'] === 'city');
    console.log(`   - 1 country (United States)`);
    console.log(`   - 1 state (Florida)`);
    console.log(`   - ${counties.length} counties`);
    console.log(`   - ${cities.length} cities`);
    
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

async function seedRegionTree(
  db: ReturnType<typeof drizzle>,
  region: RegionSeed,
  parentId: string | null
): Promise<string> {
  // Insert this region
  const [inserted] = await db
    .insert(regions)
    .values({
      name: region.name,
      regionType: region.regionType,
      parentId,
      isoCode: region.isoCode ?? null,
      population: region.population ?? null,
      metadata: {},
    })
    .returning();
  
  if (!inserted) {
    throw new Error(`Failed to insert region: ${region.name}`);
  }
  
  console.log(`  + ${region.regionType}: ${region.name}`);
  
  // Seed children
  if (region.children) {
    for (const child of region.children) {
      await seedRegionTree(db, child, inserted.id);
    }
  }
  
  return inserted.id;
}

seedRegions();
