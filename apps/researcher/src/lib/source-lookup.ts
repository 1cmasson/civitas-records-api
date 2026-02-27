/**
 * Source Lookup
 *
 * Queries the data_sources table for active, registered sources
 * so the planner agent can include them in its research plan.
 */

import { db } from '@civitas/db';
import { SourceRepository } from '@civitas/db';

export interface RegisteredSource {
  name: string;
  baseUrl: string | null;
  description: string | null;
  dataCategory: string;
  coverageScope: string;
}

const sourceRepo = new SourceRepository(db);

/**
 * Returns active data sources, optionally filtered by data categories.
 */
export async function getRegisteredSources(
  filters?: { dataCategories?: string[] },
): Promise<RegisteredSource[]> {
  if (filters?.dataCategories && filters.dataCategories.length > 0) {
    // Query per category and merge (SourceRepository filters by single category)
    const results = await Promise.all(
      filters.dataCategories.map((cat) =>
        sourceRepo.findByFilters({ status: 'active', dataCategory: cat }),
      ),
    );

    const allSources = results.flatMap((r) => r.data);
    // Deduplicate by id
    const seen = new Set<string>();
    return allSources
      .filter((s) => {
        if (seen.has(s.id)) return false;
        seen.add(s.id);
        return true;
      })
      .map(toRegisteredSource);
  }

  // No category filter — return all active sources
  const result = await sourceRepo.findByFilters({ status: 'active' });
  return result.data.map(toRegisteredSource);
}

function toRegisteredSource(s: { name: string; baseUrl: string | null; description: string | null; dataCategory: string; coverageScope: string }): RegisteredSource {
  return {
    name: s.name,
    baseUrl: s.baseUrl,
    description: s.description,
    dataCategory: s.dataCategory,
    coverageScope: s.coverageScope,
  };
}
