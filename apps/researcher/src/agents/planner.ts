/**
 * Planner Agent
 *
 * Receives a natural-language query and produces a structured ResearchPlan.
 * Determines entity type, relevant domains, region context, and ordered steps.
 */

import { createLLM } from '../lib/llm.js';
import { extractJSON } from '../lib/parse-json.js';
import { getRegisteredSources } from '../lib/source-lookup.js';
import { classifyError } from '../lib/research-error.js';
import type { ResearchAgentState, ResearchPlan } from '../lib/types.js';

const PLANNER_SYSTEM_PROMPT = `You are a civic data research planner. Given a user's query about public government data, 
create a structured research plan.

Your job is to:
1. Identify the entity (person, organization, committee) being researched
2. Determine which data domains are relevant (contributions, contracts, budgets, elections, employment, meetings)
3. Identify the geographic region (state, county, city)
4. Create ordered research steps

For each step, specify:
- action: "web_search" (find sources), "browse_url" (scrape a page), "extract_data" (parse content), or "validate" (check data)
- description: what this step accomplishes
- params: any parameters needed (search queries, URLs, etc.)

Respond with a JSON object matching this schema:
{
  "entityType": "person" | "organization" | "committee",
  "entityName": "full name",
  "domains": ["contributions", ...],
  "region": { "state": "FL", "county": "...", "city": "..." },
  "steps": [
    {
      "id": "step-1",
      "action": "web_search",
      "description": "...",
      "params": { "query": "..." },
      "status": "pending"
    }
  ],
  "reasoning": "explanation of approach"
}

Focus on official government sources: state election commissions, county clerk offices, 
city government portals, campaign finance databases. For Florida, key sources include:
- Florida Division of Elections (dos.myflorida.com)
- County Supervisor of Elections websites
- City clerk campaign finance portals

Respond ONLY with valid JSON, no markdown.`;

export async function plannerAgent(state: ResearchAgentState): Promise<Partial<ResearchAgentState>> {
  const llm = createLLM('planner');

  // Map task domains to data categories for source lookup
  const domainToCategoryMap: Record<string, string> = {
    contributions: 'campaign_finance',
    elections: 'campaign_finance',
    contracts: 'contracts',
    budgets: 'budgets',
    employment: 'employment',
    meetings: 'meetings',
  };
  const dataCategories = [
    ...new Set(
      state.input.domains
        .map((d) => domainToCategoryMap[d])
        .filter((c): c is string => c != null),
    ),
  ];

  const registeredSources = await getRegisteredSources(
    dataCategories.length > 0 ? { dataCategories } : undefined,
  );

  const userMessage = buildUserMessage(state, registeredSources);

  const response = await llm.invoke([
    { role: 'system', content: PLANNER_SYSTEM_PROMPT },
    { role: 'user', content: userMessage },
  ]);

  try {
    const content = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    const plan: ResearchPlan = extractJSON<ResearchPlan>(content);

    return {
      plan,
      currentStep: 'planning_complete',
    };
  } catch (error) {
    return {
      errors: [classifyError('llm:planner', error)],
      currentStep: 'planning_failed',
    };
  }
}

function buildUserMessage(
  state: ResearchAgentState,
  registeredSources: Awaited<ReturnType<typeof getRegisteredSources>>,
): string {
  const { input } = state;
  let msg = `Research query: "${input.query}"`;

  if (input.entity) {
    msg += `\nEntity: ${input.entity.type} - "${input.entity.name}"`;
  }
  if (input.domains.length > 0) {
    msg += `\nDomains of interest: ${input.domains.join(', ')}`;
  }
  if (input.region) {
    const parts = [input.region.city, input.region.county, input.region.state].filter(Boolean);
    if (parts.length > 0) {
      msg += `\nRegion: ${parts.join(', ')}`;
    }
  }

  if (registeredSources.length > 0) {
    msg += `\n\nKnown Data Sources (include these in your research steps when relevant):`;
    for (const src of registeredSources) {
      msg += `\n- ${src.name}`;
      if (src.baseUrl) msg += ` — ${src.baseUrl}`;
      if (src.description) msg += `\n  ${src.description}`;
    }
  }

  return msg;
}
