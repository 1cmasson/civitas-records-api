/**
 * Contributions Repository
 * Campaign contribution CRUD + duplicate detection
 */

import { eq, and, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { contributions, type Contribution, type NewContribution } from '../schema/elections.js';
import { BaseRepository, type PaginationOptions, type PaginatedResult } from './base.repo.js';

export class ContributionsRepository extends BaseRepository<typeof contributions, Contribution, NewContribution> {
  constructor(db: Database) {
    super(db, contributions);
  }

  async findByDonorPerson(donorPersonId: string, pagination: PaginationOptions = {}): Promise<PaginatedResult<Contribution>> {
    const { limit = 50, offset = 0 } = pagination;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(contributions)
        .where(eq(contributions.donorPersonId, donorPersonId))
        .limit(limit)
        .offset(offset)
        .orderBy(contributions.contributionDate),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(contributions)
        .where(eq(contributions.donorPersonId, donorPersonId)),
    ]);

    return { data, total: countResult[0]?.count ?? 0, limit, offset };
  }

  async findByDonorOrganization(donorOrgId: string, pagination: PaginationOptions = {}): Promise<PaginatedResult<Contribution>> {
    const { limit = 50, offset = 0 } = pagination;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(contributions)
        .where(eq(contributions.donorOrganizationId, donorOrgId))
        .limit(limit)
        .offset(offset)
        .orderBy(contributions.contributionDate),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(contributions)
        .where(eq(contributions.donorOrganizationId, donorOrgId)),
    ]);

    return { data, total: countResult[0]?.count ?? 0, limit, offset };
  }

  async findByCandidate(candidateId: string, pagination: PaginationOptions = {}): Promise<PaginatedResult<Contribution>> {
    const { limit = 50, offset = 0 } = pagination;

    const [data, countResult] = await Promise.all([
      this.db
        .select()
        .from(contributions)
        .where(eq(contributions.candidateId, candidateId))
        .limit(limit)
        .offset(offset)
        .orderBy(contributions.contributionDate),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(contributions)
        .where(eq(contributions.candidateId, candidateId)),
    ]);

    return { data, total: countResult[0]?.count ?? 0, limit, offset };
  }

  async findDuplicate(params: {
    donorPersonId?: string;
    donorOrganizationId?: string;
    amount: string;
    contributionDate?: Date | null;
    candidateId?: string | null;
  }): Promise<Contribution | undefined> {
    const conditions = [eq(contributions.amount, params.amount)];

    if (params.donorPersonId) {
      conditions.push(eq(contributions.donorPersonId, params.donorPersonId));
    }
    if (params.donorOrganizationId) {
      conditions.push(eq(contributions.donorOrganizationId, params.donorOrganizationId));
    }
    if (params.contributionDate) {
      conditions.push(eq(contributions.contributionDate, params.contributionDate));
    }
    if (params.candidateId) {
      conditions.push(eq(contributions.candidateId, params.candidateId));
    }

    const results = await this.db
      .select()
      .from(contributions)
      .where(and(...conditions))
      .limit(1);

    return results[0];
  }

  async findByCommittee(committeeId: string): Promise<Contribution[]> {
    return this.db
      .select()
      .from(contributions)
      .where(eq(contributions.recipientCommitteeId, committeeId))
      .orderBy(contributions.contributionDate);
  }
}
