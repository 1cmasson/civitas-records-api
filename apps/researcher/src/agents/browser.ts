/**
 * Browser Agent
 *
 * Uses Playwright to navigate websites, fill forms, handle pagination,
 * and capture content from government data portals.
 */

import { chromium, type Browser, type Page } from 'playwright';
import { createLLM } from '../lib/llm.js';
import { extractJSON } from '../lib/parse-json.js';
import { classifyError } from '../lib/research-error.js';
import { progressEmitter } from '../lib/progress-emitter.js';
import type { ResearchAgentState, BrowserResult, DiscoveredSource } from '../lib/types.js';

let browserInstance: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browserInstance) {
    browserInstance = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  }
  return browserInstance;
}

export async function closeBrowser(): Promise<void> {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}

const BROWSER_SYSTEM_PROMPT = `You are a browser navigation assistant. Given a URL and a goal, 
provide step-by-step instructions for navigating the webpage to find the needed data.

Respond with a JSON object:
{
  "steps": [
    { "action": "goto", "url": "..." },
    { "action": "fill", "selector": "...", "value": "..." },
    { "action": "click", "selector": "..." },
    { "action": "wait", "selector": "..." },
    { "action": "extract", "selector": "...", "description": "..." }
  ],
  "reasoning": "why these steps will work"
}

Common patterns for government sites:
- Search forms often have input[name="name"] or input[type="text"]
- Submit buttons are usually input[type="submit"] or button[type="submit"]
- Results are often in <table> elements
- Pagination may use links like "Next" or page numbers

Respond ONLY with valid JSON, no markdown.`;

interface NavigationStep {
  action: 'goto' | 'fill' | 'click' | 'wait' | 'extract';
  url?: string;
  selector?: string;
  value?: string;
  description?: string;
}

interface NavigationPlan {
  steps: NavigationStep[];
  reasoning: string;
}

/**
 * Try to fetch data directly from known government APIs.
 * Many government sites are SPAs that load data via APIs.
 */
async function tryDirectAPI(url: string, entityName: string, domain: string): Promise<BrowserResult | null> {
  try {
    // FEC API — campaign finance data
    if (url.includes('fec.gov')) {
      console.log(`[browser] Detected FEC site, using FEC API directly`);
      const fecApiKey = process.env['FEC_API_KEY'] ?? 'DEMO_KEY';

      // Search for candidate
      const searchUrl = `https://api.open.fec.gov/v1/candidates/search/?q=${encodeURIComponent(entityName)}&api_key=${fecApiKey}&per_page=5`;
      const searchResp = await fetch(searchUrl);

      if (searchResp.status === 429) {
        console.error(`[browser] FEC API rate limited. Set FEC_API_KEY env var for higher limits.`);
        return { url, content: '', contentType: 'html' as const, error: classifyError('fec-api', { message: 'Set FEC_API_KEY for higher limits', status: 429 }) };
      }
      if (!searchResp.ok) {
        console.error(`[browser] FEC API error: ${searchResp.status} ${searchResp.statusText}`);
        return { url, content: '', contentType: 'html' as const, error: classifyError('fec-api', { message: searchResp.statusText, status: searchResp.status }) };
      }

      const searchData = await searchResp.json() as { results?: Array<{ candidate_id: string; name: string; office_full: string; state: string; party_full: string; cycles: number[] }> };

      if (!searchData.results?.length) {
        console.log(`[browser] No FEC candidates found for "${entityName}", falling back to browser`);
        return null; // Fall through to browser scraping
      }

      const candidate = searchData.results[0]!;
      console.log(`[browser] Found FEC candidate: ${candidate.name} (${candidate.candidate_id})`);

      // Get committee IDs for the candidate
      await new Promise(r => setTimeout(r, 500)); // Rate limit delay
      const committeesUrl = `https://api.open.fec.gov/v1/candidate/${candidate.candidate_id}/committees/?api_key=${fecApiKey}&per_page=5`;
      const committeesResp = await fetch(committeesUrl);
      const committeesData = await committeesResp.json() as { results: Array<{ committee_id: string; name: string }> };

      const allReceipts: unknown[] = [];

      for (const committee of (committeesData.results ?? []).slice(0, 3)) {
        // Get receipts/contributions
        await new Promise(r => setTimeout(r, 500)); // Rate limit delay
        const receiptsUrl = `https://api.open.fec.gov/v1/schedules/schedule_a/?committee_id=${committee.committee_id}&api_key=${fecApiKey}&per_page=100&sort=-contribution_receipt_date`;
        const receiptsResp = await fetch(receiptsUrl);
        const receiptsData = await receiptsResp.json() as { results: unknown[] };
        if (receiptsData.results?.length) {
          allReceipts.push(...receiptsData.results);
        }
      }

      const content = JSON.stringify({
        candidate: {
          id: candidate.candidate_id,
          name: candidate.name,
          office: candidate.office_full,
          state: candidate.state,
          party: candidate.party_full,
        },
        committees: committeesData.results?.map(c => ({ id: c.committee_id, name: c.name })),
        contributions: allReceipts,
        totalContributions: allReceipts.length,
      }, null, 2);

      console.log(`[browser] FEC API returned ${allReceipts.length} contributions`);
      return { url, content, contentType: 'json' };
    }

    // Texas Ethics Commission
    if (url.includes('ethics.state.tx.us')) {
      console.log(`[browser] Detected TX Ethics Commission, using their search`);
      // The TX Ethics Commission search uses a POST form — fall through to browser
      return null;
    }
  } catch (error) {
    console.error(`[browser] Direct API failed:`, classifyError('fec-api', error));
  }
  return null;
}

async function navigateAndExtract(
  source: DiscoveredSource,
  entityName: string,
  domain: string,
): Promise<BrowserResult> {
  // Check if this is a known API endpoint we can fetch directly
  const apiResult = await tryDirectAPI(source.url, entityName, domain);
  if (apiResult) return apiResult;

  const browser = await getBrowser();
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  // Capture API responses made by the SPA
  const apiResponses: string[] = [];
  page.on('response', async (response) => {
    const url = response.url();
    // Capture JSON API responses (common in SPAs like FEC)
    if (response.headers()['content-type']?.includes('application/json') && response.status() === 200) {
      try {
        const body = await response.text();
        if (body.length > 100 && body.length < 500000) {
          apiResponses.push(`API Response from ${url}:\n${body}`);
        }
      } catch (error) {
        console.warn(`[browser] API response capture failed: ${classifyError('browser:playwright', error)}`);
      }
    }
  });

  try {
    // Navigate and wait for JS to render
    await page.goto(source.url, { waitUntil: 'networkidle', timeout: 30000 });
    // Extra wait for SPA rendering
    await page.waitForTimeout(3000);

    // Get structured form information for the LLM
    const pageInfo = await page.evaluate(`
      (() => {
        const title = document.title;
        const forms = Array.from(document.querySelectorAll('form')).map(form => {
          const inputs = Array.from(form.querySelectorAll('input, select, textarea')).map(el => ({
            tag: el.tagName.toLowerCase(),
            type: el.getAttribute('type') || '',
            name: el.getAttribute('name') || '',
            id: el.getAttribute('id') || '',
            placeholder: el.getAttribute('placeholder') || '',
            label: el.getAttribute('aria-label') || '',
            options: el.tagName === 'SELECT' ? Array.from(el.querySelectorAll('option')).map(o => ({
              value: o.getAttribute('value') || '',
              text: o.textContent?.trim() || ''
            })).slice(0, 20) : [],
          }));
          const buttons = Array.from(form.querySelectorAll('button, input[type="submit"]')).map(el => ({
            tag: el.tagName.toLowerCase(),
            type: el.getAttribute('type') || '',
            text: el.textContent?.trim() || el.getAttribute('value') || '',
            id: el.getAttribute('id') || '',
          }));
          return { action: form.getAttribute('action') || '', method: form.getAttribute('method') || 'get', inputs, buttons };
        });
        const links = Array.from(document.querySelectorAll('a[href]')).slice(0, 30).map(a => ({
          text: a.textContent?.trim()?.slice(0, 80) || '',
          href: a.getAttribute('href') || '',
        }));
        const bodyText = document.body?.textContent?.replace(/\\s+/g, ' ').trim().slice(0, 2000) || '';
        return JSON.stringify({ title, forms, links, bodyText });
      })()
    `) as string;

    // Ask the LLM how to navigate the page
    const llm = createLLM('researcher');
    const navResponse = await llm.invoke([
      { role: 'system', content: BROWSER_SYSTEM_PROMPT },
      {
        role: 'user',
        content: `URL: ${source.url}\nGoal: Find ${domain} data for "${entityName}"\n\nPage structure:\n${pageInfo}`,
      },
    ]);

    const navContent = typeof navResponse.content === 'string' ? navResponse.content : JSON.stringify(navResponse.content);
    let navPlan: NavigationPlan;
    try {
      navPlan = extractJSON<NavigationPlan>(navContent);
    } catch {
      // If LLM can't plan navigation, return raw page content
      return {
        url: source.url,
        content: await getCleanTextContent(page),
        contentType: 'html',
      };
    }

    // Execute navigation steps
    for (const step of navPlan.steps) {
      try {
        switch (step.action) {
          case 'goto':
            if (step.url) {
              await page.goto(step.url, { waitUntil: 'networkidle', timeout: 30000 });
            }
            break;
          case 'fill':
            if (step.selector && step.value !== undefined) {
              const el = page.locator(step.selector);
              const tag = await el.evaluate(e => e.tagName.toLowerCase()).catch(() => 'input');
              if (tag === 'select') {
                await el.selectOption(step.value);
              } else {
                await page.fill(step.selector, step.value);
              }
            }
            break;
          case 'click':
            if (step.selector) {
              await page.click(step.selector);
              await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
            }
            break;
          case 'wait':
            if (step.selector) {
              await page.waitForSelector(step.selector, { timeout: 10000 }).catch(() => {});
            }
            break;
          case 'extract':
            // Will extract content at the end
            break;
        }
      } catch (error) {
        console.warn(`[browser] Navigation step failed: ${classifyError('browser:playwright', error)}`);
      }
    }

    let content = await getCleanTextContent(page);

    // Append captured API responses — these contain the actual data for SPAs
    if (apiResponses.length > 0) {
      console.log(`[browser] Captured ${apiResponses.length} API responses`);
      content = apiResponses.join('\n\n') + '\n\n--- Page Content ---\n' + content;
    }

    return {
      url: page.url(),
      content,
      contentType: apiResponses.length > 0 ? 'json' : 'html',
    };
  } catch (error) {
    return {
      url: source.url,
      content: '',
      contentType: 'html',
      error: classifyError('browser:playwright', error),
    };
  } finally {
    await context.close();
  }
}

async function getCleanTextContent(page: Page): Promise<string> {
  // Use string-based evaluate to avoid TypeScript DOM type issues
  return page.evaluate(`
    (() => {
      const clone = document.cloneNode(true);
      clone.querySelectorAll('script, style, noscript').forEach(el => el.remove());
      const tables = clone.querySelectorAll('table');
      if (tables.length > 0) {
        const tableTexts = [];
        tables.forEach(table => {
          const rows = table.querySelectorAll('tr');
          rows.forEach(row => {
            const cells = row.querySelectorAll('td, th');
            const cellTexts = Array.from(cells).map(cell => cell.textContent?.trim() ?? '');
            tableTexts.push(cellTexts.join(' | '));
          });
          tableTexts.push('---');
        });
        return tableTexts.join('\\n');
      }
      return clone.body?.textContent?.replace(/\\s+/g, ' ').trim() ?? '';
    })()
  `) as Promise<string>;
}

export async function browserAgent(state: ResearchAgentState): Promise<Partial<ResearchAgentState>> {
  const { discoveredSources, plan } = state;

  if (!plan || discoveredSources.length === 0) {
    return {
      errors: ['No sources available for browser agent'],
      currentStep: 'browsing_failed',
    };
  }

  // Browse the top sources (sorted by relevance)
  const sortedSources = [...discoveredSources]
    .filter(s => s.credibility !== 'low')
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 5);

  const results: BrowserResult[] = [];

  for (const source of sortedSources) {
    progressEmitter.emitProgress(state.taskId, {
      taskId: state.taskId,
      agent: 'browser',
      step: 'progress',
      message: `Browsing: ${source.title || source.url}`,
      timestamp: new Date().toISOString(),
    });
    const result = await navigateAndExtract(
      source,
      plan.entityName,
      plan.domains[0] ?? 'contributions',
    );
    results.push(result);

    // Stop if we got meaningful content
    if (result.content.length > 500 && !result.error) {
      break;
    }
  }

  return {
    browserResults: results,
    currentStep: 'browsing_complete',
  };
}
