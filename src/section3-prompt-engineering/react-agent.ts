/**
 * Section 3: ReAct Agent Demo
 *
 * Demonstrates the ReAct (Reasoning + Acting) pattern using LangChain.
 * Shows how a simple prompt combined with the ReAct architecture
 * enables powerful multi-step reasoning.
 *
 * Key benefits:
 * - Simple, minimal prompts (agent architecture handles reasoning)
 * - Visible thought process (Thought → Action → Observation cycle)
 * - Automatic tool selection and chaining
 */

import { ChatOpenAI } from '@langchain/openai';
import { createAgent, tool } from 'langchain';
import { AIMessage, ToolMessage } from '@langchain/core/messages';
import { z } from 'zod';
import 'dotenv/config';


import {
  getWeatherByCity,
  getWeatherByCoordinates,
  getWeatherDescription,
  getHistoricalWeather,
  geocodeCity,
  validateHistoricalDateRange,
} from '../shared/weather-api.js';

// ============================================================================
// SIMPLE SYSTEM PROMPT
// The ReAct architecture handles reasoning - we just need basic instructions
// ============================================================================

export const SIMPLE_SYSTEM_PROMPT = `You are a helpful weather assistant.

Available capabilities:
- Current weather for any city or coordinates
- Historical weather data (from 1940 to 5 days ago)

When asked about past dates (yesterday, last week, etc.):
1. First get the current date
2. Calculate the target date
3. Fetch historical weather

Always be helpful and explain the weather conditions clearly.`;

// ============================================================================
// TOOL DEFINITIONS (using LangChain's tool function)
// ============================================================================

const getCurrentDate = tool(
  async ({ timezone = 'UTC' }) => {
    const now = new Date();

    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        weekday: 'long',
        hour12: false,
      });

      const parts = formatter.formatToParts(now);
      const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '';

      return JSON.stringify({
        current_date: `${getPart('year')}-${getPart('month')}-${getPart('day')}`,
        day_of_week: getPart('weekday'),
        timezone,
        note: 'Use current_date (YYYY-MM-DD) for date calculations.',
      });
    } catch {
      return JSON.stringify({
        current_date: now.toISOString().split('T')[0],
        timezone: 'UTC',
        error: `Invalid timezone "${timezone}", using UTC`,
      });
    }
  },
  {
    name: 'get_current_date',
    description:
      "Get today's date. ALWAYS call this FIRST when calculating relative dates like 'yesterday' or 'last week'.",
    schema: z.object({
      timezone: z
        .string()
        .optional()
        .describe('IANA timezone (e.g., "America/New_York"). Defaults to UTC.'),
    }),
  }
);

const getWeatherByCityTool = tool(
  async ({ city }) => {
    const result = await getWeatherByCity(city);

    if (!result) {
      return JSON.stringify({ error: `City "${city}" not found.` });
    }

    const { location, weather } = result;
    return JSON.stringify({
      city: location.name,
      country: location.country,
      temperature_celsius: weather.current_weather.temperature,
      weather_condition: getWeatherDescription(weather.current_weather.weathercode),
      windspeed_kmh: weather.current_weather.windspeed,
      is_daytime: weather.current_weather.is_day === 1,
    });
  },
  {
    name: 'get_weather_by_city',
    description: 'Get CURRENT weather for a city. Use for "now", "today", or "current" queries.',
    schema: z.object({
      city: z.string().describe('City name (e.g., "Tokyo", "Paris")'),
    }),
  }
);

const getWeatherByCoordinatesTool = tool(
  async ({ latitude, longitude }) => {
    if (latitude < -90 || latitude > 90) {
      return JSON.stringify({ error: `Invalid latitude ${latitude}. Must be -90 to 90.` });
    }
    if (longitude < -180 || longitude > 180) {
      return JSON.stringify({ error: `Invalid longitude ${longitude}. Must be -180 to 180.` });
    }

    const weather = await getWeatherByCoordinates(latitude, longitude);

    return JSON.stringify({
      latitude: weather.latitude,
      longitude: weather.longitude,
      temperature_celsius: weather.current_weather.temperature,
      weather_condition: getWeatherDescription(weather.current_weather.weathercode),
      windspeed_kmh: weather.current_weather.windspeed,
    });
  },
  {
    name: 'get_weather_by_coordinates',
    description: 'Get CURRENT weather for specific coordinates.',
    schema: z.object({
      latitude: z.number().describe('Latitude (-90 to 90)'),
      longitude: z.number().describe('Longitude (-180 to 180)'),
    }),
  }
);

const getHistoricalWeatherTool = tool(
  async ({ city, start_date, end_date }) => {
    // Validate dates
    const validationError = validateHistoricalDateRange(start_date, end_date);
    if (validationError) {
      return JSON.stringify({ error: validationError });
    }

    // Get city coordinates
    const location = await geocodeCity(city);
    if (!location) {
      return JSON.stringify({ error: `City "${city}" not found.` });
    }

    try {
      const weather = await getHistoricalWeather(
        location.latitude,
        location.longitude,
        start_date,
        end_date
      );

      const dailyData = weather.daily.time.map((date, i) => ({
        date,
        temp_max: weather.daily.temperature_2m_max[i],
        temp_min: weather.daily.temperature_2m_min[i],
        precipitation_mm: weather.daily.precipitation_sum[i],
        condition: getWeatherDescription(weather.daily.weathercode[i]),
      }));

      return JSON.stringify({
        city: location.name,
        country: location.country,
        period: { start_date, end_date },
        daily_weather: dailyData,
      });
    } catch (error) {
      return JSON.stringify({
        error: error instanceof Error ? error.message : 'Failed to fetch historical weather',
      });
    }
  },
  {
    name: 'get_historical_weather',
    description:
      'Get HISTORICAL weather for past dates. Call get_current_date FIRST to calculate the target date. Data available from 1940 to 5 days ago.',
    schema: z.object({
      city: z.string().describe('City name'),
      start_date: z.string().describe('Start date (YYYY-MM-DD)'),
      end_date: z.string().describe('End date (YYYY-MM-DD). Same as start_date for single day.'),
    }),
  }
);

// All tools
const tools = [getCurrentDate, getWeatherByCityTool, getWeatherByCoordinatesTool, getHistoricalWeatherTool];

// ============================================================================
// CREATE REACT AGENT
// ============================================================================

export function createWeatherAgent() {
  const model = new ChatOpenAI({
    configuration: {
      baseURL: process.env.LLM_API_BASE_URL,
    },
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL || 'claude-sonnet-4-5-20250929',
    temperature: 0,
  });

  return createAgent({
    model,
    tools,
    systemPrompt: SIMPLE_SYSTEM_PROMPT,
  });
}

// ============================================================================
// RUN AGENT WITH STREAMING OUTPUT
// Shows the full ReAct cycle: Thought → Action → Observation
// ============================================================================

export async function runAgentWithStreaming(query: string, showPrompt: boolean = true): Promise<void> {
  const agent = createWeatherAgent();

  // Print the system prompt if requested
  if (showPrompt) {
    console.log('\n' + '═'.repeat(70));
    console.log('  SYSTEM PROMPT');
    console.log('═'.repeat(70));
    console.log(SIMPLE_SYSTEM_PROMPT);
    console.log('═'.repeat(70) + '\n');
  }

  console.log(`User: ${query}\n`);
  console.log('─'.repeat(70));
  console.log('Agent Reasoning (ReAct Cycle):');
  console.log('─'.repeat(70));

  const stream = await agent.stream(
    { messages: [{ role: 'user', content: query }] },
    { streamMode: 'values' }
  );

  let stepNumber = 0;
  let finalResponse = '';
  let lastMessageCount = 0;

  for await (const chunk of stream) {
    // Each chunk contains the full state - process only new messages
    const messages = chunk.messages || [];

    for (let i = lastMessageCount; i < messages.length; i++) {
      const msg = messages[i];

      // Check for AI message with tool calls
      if (msg instanceof AIMessage && msg.tool_calls && msg.tool_calls.length > 0) {
        for (const toolCall of msg.tool_calls) {
          stepNumber++;
          console.log(`\n[Step ${stepNumber}] ACTION: ${toolCall.name}`);
          console.log(`  Args: ${JSON.stringify(toolCall.args)}`);
        }
      }
      // Check for tool results (ToolMessage)
      else if (msg instanceof ToolMessage) {
        const content = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
        console.log(`  OBSERVATION: ${content.substring(0, 200)}${content.length > 200 ? '...' : ''}`);
      }
      // Check for final AI response (no tool calls)
      else if (msg instanceof AIMessage && msg.content && (!msg.tool_calls || msg.tool_calls.length === 0)) {
        finalResponse = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
      }
    }

    lastMessageCount = messages.length;
  }

  console.log('\n' + '─'.repeat(70));
  console.log('Final Response:');
  console.log('─'.repeat(70));
  console.log(finalResponse);
  console.log('─'.repeat(70) + '\n');
}

// ============================================================================
// COMPARISON: Show different prompt strategies
// ============================================================================

const PROMPT_STRATEGIES = {
  minimal: `You are a weather assistant.`,

  simple: SIMPLE_SYSTEM_PROMPT,

  detailed: `You are an expert weather assistant with access to current and historical weather data.

IMPORTANT RULES:
1. For any question about past weather (yesterday, last week, specific dates):
   - ALWAYS call get_current_date FIRST
   - Calculate the exact date in YYYY-MM-DD format
   - Then call get_historical_weather

2. For current weather questions:
   - Use get_weather_by_city for city names
   - Use get_weather_by_coordinates for lat/long

3. Historical data is available from 1940-01-01 to 5 days ago.

4. Always include specific temperatures and conditions in your response.`,
};

export async function runPromptComparison(query: string): Promise<void> {
  console.log('\n' + '╔'.padEnd(70, '═') + '╗');
  console.log('║' + '  PROMPT STRATEGY COMPARISON'.padEnd(69) + '║');
  console.log('╚'.padEnd(70, '═') + '╝');
  console.log(`\nQuery: "${query}"\n`);

  for (const [name, prompt] of Object.entries(PROMPT_STRATEGIES)) {
    console.log('\n' + '═'.repeat(70));
    console.log(`  Strategy: ${name.toUpperCase()}`);
    console.log('═'.repeat(70));
    console.log('\nPrompt:');
    console.log('─'.repeat(40));
    console.log(prompt.substring(0, 200) + (prompt.length > 200 ? '...' : ''));
    console.log('─'.repeat(40));

    const model = new ChatOpenAI({
      configuration: {
        baseURL: process.env.LLM_API_BASE_URL,
      },
      apiKey: process.env.LLM_API_KEY,
      model: process.env.LLM_MODEL || 'claude-sonnet-4-5-20250929',
      temperature: 0,
    });

    const agent = createAgent({
      model,
      tools,
      systemPrompt: prompt,
    });

    const startTime = Date.now();
    let toolCallCount = 0;
    let response = '';

    try {
      const stream = await agent.stream(
        { messages: [{ role: 'user', content: query }] },
        { streamMode: 'values' }
      );

      let lastMessageCount = 0;

      for await (const chunk of stream) {
        const messages = chunk.messages || [];

        for (let i = lastMessageCount; i < messages.length; i++) {
          const msg = messages[i];

          if (msg instanceof AIMessage && msg.tool_calls && msg.tool_calls.length > 0) {
            toolCallCount += msg.tool_calls.length;
            for (const tc of msg.tool_calls) {
              console.log(`  → ${tc.name}(${JSON.stringify(tc.args).substring(0, 50)}...)`);
            }
          } else if (msg instanceof AIMessage && msg.content && (!msg.tool_calls || msg.tool_calls.length === 0)) {
            response = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
          }
        }

        lastMessageCount = messages.length;
      }

      const duration = Date.now() - startTime;
      console.log(`\nResult:`);
      console.log(response.substring(0, 300) + (response.length > 300 ? '...' : ''));
      console.log(`\n[Tools: ${toolCallCount} | Time: ${duration}ms]`);
    } catch (error) {
      console.log(`\nError: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  console.log('\n' + '═'.repeat(70));
  console.log('  KEY INSIGHT: ReAct architecture handles reasoning automatically.');
  console.log('  Complex prompts are often unnecessary when using agent patterns.');
  console.log('═'.repeat(70) + '\n');
}
