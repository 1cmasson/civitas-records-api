/**
 * LangGraph Research Workflow
 *
 * Orchestrates the multi-agent research pipeline as a state graph:
 * planner → web_researcher → browser → extractor → validator
 */

import { StateGraph, END, START, Annotation } from '@langchain/langgraph';
import type { ResearchAgentState, ResearchTaskInput, ResearchPlan, DiscoveredSource, BrowserResult, ExtractedRecord } from '../lib/types.js';
import { plannerAgent } from './planner.js';
import { webResearcherAgent } from './web-researcher.js';
import { browserAgent } from './browser.js';
import { extractorAgent } from './extractor.js';
import { validatorAgent } from './validator.js';

// Define the state annotation for LangGraph
const ResearchStateAnnotation = Annotation.Root({
  input: Annotation<ResearchTaskInput>,
  taskId: Annotation<string>,
  plan: Annotation<ResearchPlan | null>({ reducer: (_, v) => v, default: () => null }),
  discoveredSources: Annotation<DiscoveredSource[]>({ reducer: (old, v) => [...old, ...v], default: () => [] }),
  browserResults: Annotation<BrowserResult[]>({ reducer: (old, v) => [...old, ...v], default: () => [] }),
  extractedRecords: Annotation<ExtractedRecord[]>({ reducer: (_, v) => v, default: () => [] }),
  validationIssues: Annotation<string[]>({ reducer: (old, v) => [...old, ...v], default: () => [] }),
  currentStep: Annotation<string>({ reducer: (_, v) => v, default: () => 'start' }),
  errors: Annotation<string[]>({ reducer: (old, v) => [...old, ...v], default: () => [] }),
  messages: Annotation<unknown[]>({ reducer: (old, v) => [...old, ...v], default: () => [] }),
});

// Conditional routing after each step
function routeAfterPlanning(state: ResearchAgentState): string {
  if (state.currentStep === 'planning_failed') return 'error';
  return 'web_researcher';
}

function routeAfterResearch(state: ResearchAgentState): string {
  if (state.currentStep === 'research_failed') return 'error';
  if (state.discoveredSources.length === 0) return 'error';
  return 'browser';
}

function routeAfterBrowsing(state: ResearchAgentState): string {
  if (state.currentStep === 'browsing_failed') return 'error';
  const hasContent = state.browserResults.some(r => r.content.length > 50 && !r.error);
  if (!hasContent) return 'error';
  return 'extractor';
}

function routeAfterExtraction(state: ResearchAgentState): string {
  if (state.currentStep === 'extraction_failed' || state.currentStep === 'extraction_empty') return 'error';
  return 'validator';
}

function routeAfterValidation(state: ResearchAgentState): string {
  return END;
}

// Error handler node
function errorNode(state: ResearchAgentState): Partial<ResearchAgentState> {
  if (state.errors.length > 0) {
    console.error(`[workflow] Pipeline failed at step "${state.currentStep}" with ${state.errors.length} error(s):`);
    for (const err of state.errors) {
      console.error(`  ⚠ ${err}`);
    }
  }
  return {
    currentStep: 'failed',
  };
}

export type ResearchWorkflow = ReturnType<typeof createResearchWorkflow>;

export function createResearchWorkflow() {
  const graph = new StateGraph(ResearchStateAnnotation)
    // Add nodes
    .addNode('planner', plannerAgent)
    .addNode('web_researcher', webResearcherAgent)
    .addNode('browser', browserAgent)
    .addNode('extractor', extractorAgent)
    .addNode('validator', validatorAgent)
    .addNode('error', errorNode)

    // Add edges
    .addEdge(START, 'planner')
    .addConditionalEdges('planner', routeAfterPlanning, {
      web_researcher: 'web_researcher',
      error: 'error',
    })
    .addConditionalEdges('web_researcher', routeAfterResearch, {
      browser: 'browser',
      error: 'error',
    })
    .addConditionalEdges('browser', routeAfterBrowsing, {
      extractor: 'extractor',
      error: 'error',
    })
    .addConditionalEdges('extractor', routeAfterExtraction, {
      validator: 'validator',
      error: 'error',
    })
    .addConditionalEdges('validator', routeAfterValidation, {
      [END]: END,
    })
    .addEdge('error', END);

  return graph.compile();
}
