/**
 * OpenRouter LLM Client Setup
 *
 * Uses @langchain/openai with OpenRouter's OpenAI-compatible API.
 * Model selection is configurable per agent role.
 */

import { ChatOpenAI } from '@langchain/openai';

export interface LLMConfig {
  apiKey: string;
  baseURL: string;
  defaultModel: string;
  models: Record<string, string>;
}

function getConfig(): LLMConfig {
  const apiKey = process.env['OPENROUTER_API_KEY'];
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY environment variable is required');
  }

  return {
    apiKey,
    baseURL: process.env['OPENROUTER_BASE_URL'] ?? 'https://openrouter.ai/api/v1',
    defaultModel: process.env['OPENROUTER_DEFAULT_MODEL'] ?? 'anthropic/claude-sonnet-4',
    models: {
      planner: process.env['OPENROUTER_PLANNER_MODEL'] ?? 'anthropic/claude-sonnet-4',
      researcher: process.env['OPENROUTER_RESEARCHER_MODEL'] ?? 'anthropic/claude-sonnet-4',
      extractor: process.env['OPENROUTER_EXTRACTOR_MODEL'] ?? 'anthropic/claude-opus-4.6',
      validator: process.env['OPENROUTER_VALIDATOR_MODEL'] ?? 'anthropic/claude-sonnet-4',
    },
  };
}

export function createLLM(agentRole?: string): ChatOpenAI {
  const config = getConfig();
  const model = agentRole ? (config.models[agentRole] ?? config.defaultModel) : config.defaultModel;
  return new ChatOpenAI({
    openAIApiKey: config.apiKey,
    modelName: model,
    configuration: {
      baseURL: config.baseURL,
    },
    temperature: 0,
  });
}
