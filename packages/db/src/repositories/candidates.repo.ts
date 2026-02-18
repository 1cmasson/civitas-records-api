/**
 * Candidates Repository
 * Candidate CRUD + election lookups
 */

import { eq, and, ilike, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { candidates, type Candidate, type NewCandidate } from '../schema/elections.js';
import { people } from '../schema/people.js';
import { BaseRepository } from './base.repo.js';

export class CandidatesRepository extends BaseRepository<typeof candidates, Candidate, NewCandidate> {
  constructor(db: Database) {
    super(db, candidates);
  }

  async findByPersonId(personId: string): Promise<Candidate[]> {
    return this.db
      .select()
      .from(candidates)
      .where(eq(candidates.personId, personId))
      .orderBy(candidates.createdAt);
  }

  async findByElection(electionId: string): Promise<Candidate[]> {
    return this.db
      .select()
      .from(candidates)
      .where(eq(candidates.electionId, electionId))
      .orderBy(candidates.officeSought);
  }

  async findByName(name: string): Promise<Array<Candidate & { personName: string }>> {
    const results = await this.db
      .select({
        id: candidates.id,
        personId: candidates.personId,
        electionId: candidates.electionId,
        campaignCommitteeId: candidates.campaignCommitteeId,
        officeSought: candidates.officeSought,
        partyAffiliation: candidates.partyAffiliation,
        incumbent: candidates.incumbent,
        status: candidates.status,
        outcome: candidates.outcome,
        votesReceived: candidates.votesReceived,
        votePercentage: candidates.votePercentage,
        sourceExtractedRecordId: candidates.sourceExtractedRecordId,
        createdAt: candidates.createdAt,
        updatedAt: candidates.updatedAt,
        personName: people.canonicalName,
      })
      .from(candidates)
      .innerJoin(people, eq(candidates.personId, people.id))
      .where(
        sql`${people.canonicalName} % ${name} OR ${people.canonicalName} ILIKE ${`%${name}%`}`
      )
      .orderBy(sql`similarity(${people.canonicalName}, ${name}) DESC`)
      .limit(10);

    return results;
  }

  async findOrCreate(data: NewCandidate): Promise<{ candidate: Candidate; created: boolean }> {
    // Check for existing candidate with same person + election + office
    const existing = await this.db
      .select()
      .from(candidates)
      .where(
        and(
          eq(candidates.personId, data.personId),
          eq(candidates.electionId, data.electionId),
          eq(candidates.officeSought, data.officeSought),
        )
      )
      .limit(1);

    const match = existing[0];
    if (match) {
      return { candidate: match, created: false };
    }

    const candidate = await this.create(data);
    return { candidate, created: true };
  }
}
