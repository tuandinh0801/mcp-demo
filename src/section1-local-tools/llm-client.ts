/**
 * OpenAI-compatible LLM Client
 * Configured for SAP AI Proxy
 */

import OpenAI from 'openai';
import 'dotenv/config';

export const llmClient = new OpenAI({
  baseURL: process.env.LLM_API_BASE_URL,
  apiKey: process.env.LLM_API_KEY,
});

export const MODEL = process.env.LLM_MODEL || 'claude-sonnet-4-5-20250929';
