/**
 * People Repository
 * Person CRUD + fuzzy name matching
 */

import { eq, and, ilike, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { people, type Person, type NewPerson } from '../schema/people.js';
import { BaseRepository } from './base.repo.js';

export class PeopleRepository extends BaseRepository<typeof people, Person, NewPerson> {
  constructor(db: Database) {
    super(db, people);
  }

  async findByName(name: string): Promise<Person[]> {
    return this.db
      .select()
      .from(people)
      .where(
        sql`${people.canonicalName} % ${name} OR ${people.canonicalName} ILIKE ${`%${name}%`}`
      )
      .orderBy(sql`similarity(${people.canonicalName}, ${name}) DESC`)
      .limit(10);
  }

  async findByExactName(name: string): Promise<Person | undefined> {
    const results = await this.db
      .select()
      .from(people)
      .where(ilike(people.canonicalName, name))
      .limit(1);
    return results[0];
  }

  async findOrCreate(data: NewPerson): Promise<{ person: Person; created: boolean }> {
    // Try exact name match first
    const existing = await this.findByExactName(data.canonicalName);
    if (existing) {
      return { person: existing, created: false };
    }

    // Try fuzzy match with high similarity
    const fuzzyMatches = await this.db
      .select()
      .from(people)
      .where(sql`similarity(${people.canonicalName}, ${data.canonicalName}) > 0.8`)
      .orderBy(sql`similarity(${people.canonicalName}, ${data.canonicalName}) DESC`)
      .limit(1);

    const fuzzyMatch = fuzzyMatches[0];
    if (fuzzyMatch) {
      return { person: fuzzyMatch, created: false };
    }

    const person = await this.create(data);
    return { person, created: true };
  }

  async findByExternalId(source: string, id: string): Promise<Person | undefined> {
    const results = await this.db
      .select()
      .from(people)
      .where(sql`${people.externalIds}->>${source} = ${id}`)
      .limit(1);
    return results[0];
  }

  async findByType(personType: string): Promise<Person[]> {
    return this.db
      .select()
      .from(people)
      .where(eq(people.personType, personType))
      .orderBy(people.canonicalName);
  }

  async addAlias(id: string, alias: string): Promise<Person | undefined> {
    const results = await this.db
      .update(people)
      .set({
        aliases: sql`CASE
          WHEN ${people.aliases} IS NULL THEN ${JSON.stringify([alias])}::jsonb
          WHEN NOT ${people.aliases} @> ${JSON.stringify([alias])}::jsonb
          THEN ${people.aliases} || ${JSON.stringify([alias])}::jsonb
          ELSE ${people.aliases}
        END`,
        updatedAt: new Date(),
      })
      .where(eq(people.id, id))
      .returning();
    return results[0];
  }
}
