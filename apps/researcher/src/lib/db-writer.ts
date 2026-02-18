/**
 * Database Writer
 *
 * Takes approved ReviewPayload and inserts records into PostgreSQL
 * via @civitas/db. Handles entity matching and provenance tracking.
 */

import { db, sql } from '@civitas/db';
import { PeopleRepository, OrganizationsRepository, ContributionsRepository, ExtractedRecordsRepository } from '@civitas/db';
import { rawDocuments, dataSources } from '@civitas/db';
import type { NewPerson, NewOrganization, NewContribution, NewExtractedRecord } from '@civitas/db';
import type { ReviewPayload, ExtractedRecord } from './types.js';

export interface WriteResult {
  taskId: string;
  insertedCount: number;
  skippedCount: number;
  errors: string[];
  details: {
    peopleCreated: number;
    organizationsCreated: number;
    contributionsInserted: number;
    extractedRecordsCreated: number;
  };
}

const peopleRepo = new PeopleRepository(db);
const orgsRepo = new OrganizationsRepository(db);
const contributionsRepo = new ContributionsRepository(db);
const extractedRecordsRepo = new ExtractedRecordsRepository(db);

export async function writeApprovedRecords(payload: ReviewPayload): Promise<WriteResult> {
  const result: WriteResult = {
    taskId: payload.taskId,
    insertedCount: 0,
    skippedCount: 0,
    errors: [],
    details: {
      peopleCreated: 0,
      organizationsCreated: 0,
      contributionsInserted: 0,
      extractedRecordsCreated: 0,
    },
  };

  // Ensure we have a data source for researcher-generated records
  const sourceId = await getOrCreateResearcherSource();

  // Create a raw document entry for provenance
  const rawDocId = await createResearchDocument(payload, sourceId);

  for (const record of payload.records) {
    try {
      await insertRecord(record, payload, sourceId, rawDocId, result);
      result.insertedCount++;
    } catch (error) {
      result.errors.push(`Failed to insert record ${record.id}: ${String(error)}`);
      result.skippedCount++;
    }
  }

  return result;
}

async function insertRecord(
  record: ExtractedRecord,
  payload: ReviewPayload,
  sourceId: string,
  rawDocId: string,
  result: WriteResult,
): Promise<void> {
  switch (record.domain) {
    case 'contributions':
      await insertContribution(record, sourceId, rawDocId, result);
      break;
    case 'contracts':
      // TODO: Implement contracts insertion
      console.log(`[db-writer] Contracts insertion not yet implemented for record ${record.id}`);
      break;
    case 'budgets':
      // TODO: Implement budgets insertion
      console.log(`[db-writer] Budgets insertion not yet implemented for record ${record.id}`);
      break;
    default:
      console.log(`[db-writer] Unknown domain "${record.domain}" for record ${record.id}`);
  }
}

async function insertContribution(
  record: ExtractedRecord,
  sourceId: string,
  rawDocId: string,
  result: WriteResult,
): Promise<void> {
  const data = record.data;

  // Create extracted_record for provenance
  const extractedRecordData: NewExtractedRecord = {
    rawDocumentId: rawDocId,
    sourceId,
    recordType: 'contribution',
    extractedData: data,
    extractionMethod: 'researcher_agent',
    extractionConfidence: String(record.confidence),
    validationErrors: record.issues.length > 0
      ? record.issues.map(i => ({ message: i }))
      : null,
  };
  const extractedRec = await extractedRecordsRepo.create(extractedRecordData);
  result.details.extractedRecordsCreated++;

  // Find or create donor
  const donorName = String(data['donorName'] ?? 'Unknown');
  const donorType = String(data['donorType'] ?? 'individual');
  let donorPersonId: string | null = null;
  let donorOrgId: string | null = null;

  if (donorType === 'individual') {
    const donorAddress = data['donorAddress'];
    const personData: NewPerson = {
      canonicalName: donorName,
      personType: 'donor',
      addresses: donorAddress ? [{ raw: String(donorAddress) }] : [],
      metadata: {
        employer: data['donorEmployer'] ?? null,
        occupation: data['donorOccupation'] ?? null,
      },
      firstSeenSourceId: sourceId,
    };
    const { person, created } = await peopleRepo.findOrCreate(personData);
    donorPersonId = person.id;
    if (created) result.details.peopleCreated++;
  } else if (donorType === 'organization' || donorType === 'committee') {
    const orgData: NewOrganization = {
      canonicalName: donorName,
      orgType: donorType,
      firstSeenSourceId: sourceId,
    };
    const { organization, created } = await orgsRepo.findOrCreate(orgData);
    donorOrgId = organization.id;
    if (created) result.details.organizationsCreated++;
  }

  // Find or create recipient (as a person if no committee match)
  const recipientName = String(data['recipientName'] ?? '');
  let recipientPersonId: string | null = null;
  if (recipientName) {
    const recipientData: NewPerson = {
      canonicalName: recipientName,
      personType: 'politician',
      firstSeenSourceId: sourceId,
    };
    const { person, created } = await peopleRepo.findOrCreate(recipientData);
    recipientPersonId = person.id;
    if (created) result.details.peopleCreated++;
  }

  // Parse contribution date
  let contributionDate: Date | undefined;
  const rawDate = data['contributionDate'];
  if (rawDate) {
    const parsed = new Date(String(rawDate));
    if (!isNaN(parsed.getTime())) {
      contributionDate = parsed;
    }
  }

  // Parse amount
  const amount = String(data['amount'] ?? '0');

  // Check for duplicates
  const duplicate = await contributionsRepo.findDuplicate({
    donorPersonId: donorPersonId ?? undefined,
    donorOrganizationId: donorOrgId ?? undefined,
    amount,
    contributionDate: contributionDate ?? null,
  });

  if (duplicate) {
    result.skippedCount++;
    result.insertedCount--; // Offset the increment in the caller
    return;
  }

  // Insert contribution
  const reportedAddress = data['donorAddress'];
  const reportedEmployer = data['donorEmployer'];
  const reportedOccupation = data['donorOccupation'];

  const contributionData: NewContribution = {
    donorPersonId,
    donorOrganizationId: donorOrgId,
    donorType: donorType,
    amount,
    contributionDate: contributionDate ?? null,
    contributionType: String(data['contributionType'] ?? 'monetary'),
    reportedDonorName: donorName,
    reportedDonorAddress: reportedAddress ? String(reportedAddress) : null,
    reportedDonorEmployer: reportedEmployer ? String(reportedEmployer) : null,
    reportedDonorOccupation: reportedOccupation ? String(reportedOccupation) : null,
    sourceExtractedRecordId: extractedRec.id,
    sourceDocumentUrl: record.sourceUrl,
    metadata: {
      researchTaskId: record.id,
      recipientName,
    },
  };

  await contributionsRepo.create(contributionData);
  result.details.contributionsInserted++;
}

let _researcherSourceId: string | null = null;

async function getOrCreateResearcherSource(): Promise<string> {
  if (_researcherSourceId) return _researcherSourceId;

  const existing = await db
    .select()
    .from(dataSources)
    .where(sql`${dataSources.name} = ${'Researcher Agent'}`)
    .limit(1);

  const found = existing[0];
  if (found) {
    _researcherSourceId = found.id;
    return found.id;
  }

  const results = await db
    .insert(dataSources)
    .values({
      name: 'Researcher Agent',
      sourceType: 'api',
      dataCategory: 'campaign_finance',
      coverageScope: 'federal',
      baseUrl: 'internal://researcher',
      accessMethod: 'api',
      status: 'active',
      reliabilityScore: '0.80',
    })
    .returning();

  const source = results[0];
  if (!source) throw new Error('Failed to create Researcher Agent data source');

  _researcherSourceId = source.id;
  return source.id;
}

async function createResearchDocument(
  payload: ReviewPayload,
  sourceId: string,
): Promise<string> {
  const { createHash } = await import('node:crypto');

  const contentStr = JSON.stringify({
    taskId: payload.taskId,
    summary: payload.summary,
    recordCount: payload.records.length,
    timestamp: new Date().toISOString(),
  });

  const contentHash = createHash('sha256').update(contentStr).digest('hex');
  const urlStr = `research://${payload.taskId}`;
  const urlHash = createHash('sha256').update(urlStr).digest('hex');

  const results = await db
    .insert(rawDocuments)
    .values({
      sourceId,
      url: urlStr,
      urlHash,
      contentHash,
      contentType: 'application/json',
      rawContent: contentStr,
      contentSizeBytes: contentStr.length,
      extractedText: payload.summary,
      parseStatus: 'completed',
      parsedAt: new Date(),
    })
    .returning();

  const doc = results[0];
  if (!doc) throw new Error('Failed to create research document');
  return doc.id;
}
