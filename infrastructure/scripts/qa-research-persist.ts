/**
 * QA Research & Persist Script
 *
 * Runs a research query through the full pipeline and keeps the results
 * in the QA database for manual inspection via pgAdmin or psql.
 *
 * Usage:
 *   cd apps/researcher
 *   npx tsx ../../infrastructure/scripts/qa-research-persist.ts [query]
 *
 * Default query: "Find campaign contributions for Marco Rubio in Florida"
 *
 * Prerequisites:
 *   - QA Docker services running (docker compose -f docker-compose.qa.yml up -d)
 *   - Migrations applied (cd packages/db && DATABASE_URL=... pnpm db:migrate)
 *   - .env.qa configured with API keys
 */

import { config } from 'dotenv';
import { resolve } from 'path';

// Load QA environment
const envPath = resolve(process.cwd(), '../../.env.qa');
config({ path: envPath });

async function main() {
  const query = process.argv[2] || 'Find campaign contributions for Marco Rubio in Florida';

  console.log('='.repeat(60));
  console.log('QA Research & Persist');
  console.log('='.repeat(60));
  console.log(`Query: ${query}`);
  console.log(`Database: ${process.env['DATABASE_URL']?.replace(/:[^:@]+@/, ':***@')}`);
  console.log('');

  // Build the app
  console.log('🔧 Building app...');
  const { buildApp } = await import('../../apps/researcher/src/app.js');
  const app = await buildApp({ logger: false });
  await app.ready();
  console.log('✅ App ready');

  // Submit research task
  console.log('\n📋 Submitting research task...');
  const response = await app.inject({
    method: 'POST',
    url: '/research/tasks',
    payload: {
      query,
      domains: ['contributions'],
      entity: { type: 'person', name: query.replace(/^.*for\s+/i, '').replace(/\s+in\s+.*$/i, '') },
      region: { state: 'FL' },
      output: { format: 'civitas', reviewRequired: true },
    },
  });

  const { taskId } = JSON.parse(response.body);
  console.log(`✅ Task created: ${taskId}`);

  // Wait for completion
  console.log('\n⏳ Waiting for research to complete (this may take 2-3 minutes)...');
  const startTime = Date.now();

  let task: any;
  while (Date.now() - startTime < 300000) {
    const statusResponse = await app.inject({
      method: 'GET',
      url: `/research/tasks/${taskId}`,
    });
    task = JSON.parse(statusResponse.body);

    if (['awaiting_review', 'approved', 'rejected', 'failed'].includes(task.status)) {
      break;
    }

    const elapsed = Math.round((Date.now() - startTime) / 1000);
    process.stdout.write(`\r  Status: ${task.status} (${elapsed}s elapsed)`);
    await new Promise(resolve => setTimeout(resolve, 3000));
  }

  console.log(`\n✅ Task status: ${task.status}`);

  if (task.status === 'failed') {
    console.log('\n❌ Research failed:', task.errors);
    await app.close();
    process.exit(1);
  }

  if (task.status !== 'awaiting_review') {
    console.log('\n⚠️  Unexpected status:', task.status);
    await app.close();
    process.exit(1);
  }

  // Show results before approving
  console.log(`\n📊 Found ${task.results?.length ?? 0} records:`);
  for (const record of task.results ?? []) {
    const data = record.data;
    console.log(`  - ${data.donorName ?? 'Unknown'}: $${data.amount ?? '?'} → ${data.candidateName ?? data.recipientName ?? 'Unknown'} (confidence: ${record.confidence})`);
  }

  // Auto-approve to persist to database
  console.log('\n💾 Approving and writing to database...');
  const approveResponse = await app.inject({
    method: 'POST',
    url: `/research/tasks/${taskId}/approve`,
    payload: { notes: 'QA persist script - data kept for manual inspection' },
  });

  const approveResult = JSON.parse(approveResponse.body);

  if (approveResult.status === 'approved' && approveResult.writeResult) {
    const wr = approveResult.writeResult;
    console.log(`✅ Written to database:`);
    console.log(`   Inserted: ${wr.insertedCount} records`);
    console.log(`   Skipped:  ${wr.skippedCount} duplicates`);
    console.log(`   Errors:   ${wr.errors?.length ?? 0}`);
    if (wr.details) {
      console.log(`   Details:`);
      console.log(`     People created:       ${wr.details.peopleCreated}`);
      console.log(`     Organizations created: ${wr.details.organizationsCreated}`);
      console.log(`     Contributions:         ${wr.details.contributionsInserted}`);
      console.log(`     Extracted records:     ${wr.details.extractedRecordsCreated}`);
    }
  } else {
    console.log('⚠️  Approve result:', JSON.stringify(approveResult, null, 2));
  }

  // Print summary for manual inspection
  console.log('\n' + '='.repeat(60));
  console.log('DATA PERSISTED - inspect with:');
  console.log('='.repeat(60));
  console.log('');
  console.log('pgAdmin:  http://localhost:5050');
  console.log('  Email:  admin@civitas.dev');
  console.log('  Pass:   admin');
  console.log('');
  console.log('Or via psql:');
  console.log('  docker exec -it civitas-postgres-qa psql -U civitas -d civitas_qa');
  console.log('');
  console.log('Useful queries:');
  console.log('  SELECT * FROM people;');
  console.log('  SELECT * FROM organizations;');
  console.log('  SELECT * FROM contributions;');
  console.log('  SELECT * FROM extracted_records;');
  console.log('  SELECT * FROM raw_documents;');
  console.log('');

  await app.close();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
