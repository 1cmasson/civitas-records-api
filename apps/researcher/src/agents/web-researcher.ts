/**
 * Web Researcher Agent
 *
 * Uses LLM with web search tool to find relevant public data sources.
 * Validates source credibility and returns a list of URLs to scrape.
 */

import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { createLLM } from '../lib/llm.js';
import { extractJSON } from '../lib/parse-json.js';
import { classifyError } from '../lib/research-error.js';
import { progressEmitter } from '../lib/progress-emitter.js';
import type { ResearchAgentState, DiscoveredSource } from '../lib/types.js';
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';

// Web search tool — uses a simple fetch-based approach via a search API
const webSearchTool = tool(
  async ({ query }: { query: string }): Promise<string> => {
    const apiKey = process.env['TAVILY_API_KEY'];
    if (!apiKey) {
      // Fallback: do a basic Google search scrape
      try {
        const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
        const response = await fetch(searchUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        });
        const html = await response.text();
        // Extract URLs from Google results
        const urlMatches = html.match(/https?:\/\/[^\s"<>]+/g) ?? [];
        const uniqueUrls = [...new Set(urlMatches)]
          .filter(u => !u.includes('google.com') && !u.includes('gstatic') && !u.includes('googleapis'))
          .slice(0, 10);
        return JSON.stringify(uniqueUrls.map(url => ({ url, title: url, snippet: '' })));
      } catch (error) {
        return JSON.stringify({ results: [], note: classifyError('google-fallback', error) });
      }
    }

    try {
      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          query,
          search_depth: 'advanced',
          include_domains: [],
          max_results: 10,
        }),
      });

      if (!response.ok) {
        const err = new Error(`Tavily API error: ${response.statusText}`);
        (err as any).status = response.status;
        throw err;
      }

      const data = await response.json() as { results: Array<{ url: string; title: string; content: string }> };
      return JSON.stringify(data.results.map((r: { url: string; title: string; content: string }) => ({
        url: r.url,
        title: r.title,
        snippet: r.content,
      })));
    } catch (error) {
      return JSON.stringify({ error: classifyError('tavily', error) });
    }
  },
  {
    name: 'web_search',
    description: 'Search the web for relevant public data sources. Use specific queries targeting government websites and campaign finance databases.',
    schema: z.object({
      query: z.string().describe('Search query to find public data sources'),
    }),
  }
);

const RESEARCHER_SYSTEM_PROMPT = `You are a civic data source researcher. Your job is to find official, credible public data sources 
for the given research plan.

Use the web_search tool to find relevant government websites, campaign finance databases, and official portals.

For each source you find, evaluate:
- credibility: "high" (government/official), "medium" (news/aggregator), "low" (unverified)
- sourceType: "government", "official", "news", or "other"
- relevance: 0-1 score for how relevant the source is

IMPORTANT: Prefer sources with public APIs or direct data access:
- FEC (fec.gov) for federal campaign contributions — ALWAYS include for federal candidates
- State election commissions for state-level data
- OpenSecrets.org for aggregated data
- City/county clerk websites for local data

For federal candidates/campaigns, ALWAYS include these URLs:
- https://www.fec.gov/data/receipts/?contributor_name=CANDIDATE_NAME (replace with actual name)
- https://www.fec.gov/data/candidate/ pages

Prefer .gov domains, state/county/city official websites, and established public records databases.

After searching, respond with a JSON array of discovered sources:
[
  {
    "url": "https://...",
    "title": "Source name",
    "description": "What data is available here",
    "credibility": "high",
    "sourceType": "government",
    "relevance": 0.9
  }
]

Respond ONLY with a valid JSON array, no markdown.`;

export async function webResearcherAgent(state: ResearchAgentState): Promise<Partial<ResearchAgentState>> {
  const llm = createLLM('researcher');
  const llmWithTools = llm.bindTools([webSearchTool]);

  const { plan } = state;
  if (!plan) {
    return {
      errors: ['No research plan available for web researcher'],
      currentStep: 'research_failed',
    };
  }

  // Build search queries from the plan
  const searchSteps = plan.steps.filter(s => s.action === 'web_search');
  const queries = searchSteps.map(s => (s.params as { query?: string }).query ?? plan.entityName);

  let userMessage = `Research plan:\n- Entity: ${plan.entityType} "${plan.entityName}"\n- Domains: ${plan.domains.join(', ')}`;
  if (plan.region.state || plan.region.city) {
    userMessage += `\n- Region: ${[plan.region.city, plan.region.county, plan.region.state].filter(Boolean).join(', ')}`;
  }
  userMessage += `\n\nSearch for official public data sources. Suggested queries:\n${queries.map((q, i) => `${i + 1}. ${q}`).join('\n')}`;

  const messages = [
    new SystemMessage(RESEARCHER_SYSTEM_PROMPT),
    new HumanMessage(userMessage),
  ];

  // Allow up to 5 tool call iterations
  let response = await llmWithTools.invoke(messages);
  let iterations = 0;

  while (response.tool_calls && response.tool_calls.length > 0 && iterations < 5) {
    iterations++;

    // Add the assistant's response (with tool_calls) to messages
    messages.push(response);

    // Execute each tool call and add results
    for (const toolCall of response.tool_calls) {
      if (toolCall.name === 'web_search') {
        const searchQuery = (toolCall.args as { query: string }).query;
        progressEmitter.emitProgress(state.taskId, {
          taskId: state.taskId,
          agent: 'web_researcher',
          step: 'progress',
          message: `Searching: "${searchQuery}"`,
          timestamp: new Date().toISOString(),
        });
        const result = await webSearchTool.invoke(toolCall.args as { query: string });
        const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
        messages.push(new ToolMessage({
          content: resultStr,
          tool_call_id: toolCall.id ?? '',
        }));
      }
    }

    response = await llmWithTools.invoke(messages);
  }

  // If the final response has empty content, ask the LLM to provide the JSON summary
  let content = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
  if (!content || content.trim() === '' || content === '[]') {
    messages.push(response);
    messages.push(new HumanMessage('Now provide your final answer as a JSON array of discovered sources. Respond ONLY with the JSON array.'));
    const finalResponse = await llmWithTools.invoke(messages);
    content = typeof finalResponse.content === 'string' ? finalResponse.content : JSON.stringify(finalResponse.content);
  }

  try {
    const sources: DiscoveredSource[] = extractJSON<DiscoveredSource[]>(content);

    return {
      discoveredSources: sources,
      currentStep: 'research_complete',
    };
  } catch (error) {
    return {
      errors: [classifyError('llm:researcher', error)],
      currentStep: 'research_failed',
    };
  }
}
