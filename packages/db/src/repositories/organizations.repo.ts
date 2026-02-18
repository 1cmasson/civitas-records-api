/**
 * Organizations Repository
 * Organization CRUD + fuzzy name matching
 */

import { eq, ilike, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { organizations, type Organization, type NewOrganization } from '../schema/organizations.js';
import { BaseRepository } from './base.repo.js';

export class OrganizationsRepository extends BaseRepository<typeof organizations, Organization, NewOrganization> {
  constructor(db: Database) {
    super(db, organizations);
  }

  async findByName(name: string): Promise<Organization[]> {
    return this.db
      .select()
      .from(organizations)
      .where(
        sql`${organizations.canonicalName} % ${name} OR ${organizations.canonicalName} ILIKE ${`%${name}%`}`
      )
      .orderBy(sql`similarity(${organizations.canonicalName}, ${name}) DESC`)
      .limit(10);
  }

  async findByExactName(name: string): Promise<Organization | undefined> {
    const results = await this.db
      .select()
      .from(organizations)
      .where(ilike(organizations.canonicalName, name))
      .limit(1);
    return results[0];
  }

  async findOrCreate(data: NewOrganization): Promise<{ organization: Organization; created: boolean }> {
    const existing = await this.findByExactName(data.canonicalName);
    if (existing) {
      return { organization: existing, created: false };
    }

    // Fuzzy match
    const fuzzyMatches = await this.db
      .select()
      .from(organizations)
      .where(sql`similarity(${organizations.canonicalName}, ${data.canonicalName}) > 0.8`)
      .orderBy(sql`similarity(${organizations.canonicalName}, ${data.canonicalName}) DESC`)
      .limit(1);

    const fuzzyMatch = fuzzyMatches[0];
    if (fuzzyMatch) {
      return { organization: fuzzyMatch, created: false };
    }

    const organization = await this.create(data);
    return { organization, created: true };
  }

  async findByType(orgType: string): Promise<Organization[]> {
    return this.db
      .select()
      .from(organizations)
      .where(eq(organizations.orgType, orgType))
      .orderBy(organizations.canonicalName);
  }

  async findByRegion(regionId: string): Promise<Organization[]> {
    return this.db
      .select()
      .from(organizations)
      .where(eq(organizations.regionId, regionId))
      .orderBy(organizations.canonicalName);
  }

  async findByExternalId(source: string, id: string): Promise<Organization | undefined> {
    const results = await this.db
      .select()
      .from(organizations)
      .where(sql`${organizations.externalIds}->>${source} = ${id}`)
      .limit(1);
    return results[0];
  }
}
