/**
 * Section 3: ReAct Agent Demo
 *
 * Demonstrates the ReAct (Reasoning + Acting) pattern using LangChain.
 *
 * Key concepts:
 * - ReAct = Reasoning + Acting in an interleaved loop
 * - Agent automatically decides which tools to use
 * - Simple prompts work well because the architecture handles reasoning
 * - Visible thought process: Thought → Action → Observation
 */

import * as readline from 'readline';
import { runAgentWithStreaming, runPromptComparison, SIMPLE_SYSTEM_PROMPT } from './react-agent.js';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
}

// ============================================================================
// TEST QUERIES
// ============================================================================

const TEST_QUERIES = [
  {
    query: 'What is the weather in Tokyo right now?',
    category: 'Current Weather',
    note: 'Simple single tool call',
  },
  {
    query: 'What was the weather yesterday in Paris?',
    category: 'Historical Weather',
    note: 'Requires: get_current_date → calculate date → get_historical_weather',
  },
  {
    query: 'Compare the weather today vs last week in London',
    category: 'Multi-step Comparison',
    note: 'Requires multiple tool calls and synthesis',
  },
  {
    query: 'What is the weather at coordinates 35.6762, 139.6503?',
    category: 'Coordinates',
    note: 'Uses get_weather_by_coordinates',
  },
  {
    query: 'What was the weather on Christmas 2023 in New York?',
    category: 'Specific Date',
    note: 'Direct date, may skip get_current_date',
  },
];

// ============================================================================
// DEMO FUNCTIONS
// ============================================================================

async function runSingleQueryDemo(): Promise<void> {
  console.log('\n' + '═'.repeat(70));
  console.log('  SINGLE QUERY DEMO');
  console.log('  Watch the ReAct cycle: Thought → Action → Observation');
  console.log('═'.repeat(70));

  console.log('\nAvailable test queries:\n');
  TEST_QUERIES.forEach((q, i) => {
    console.log(`  ${i + 1}. [${q.category}] "${q.query}"`);
    console.log(`     → ${q.note}\n`);
  });

  const choice = await prompt('Select query (1-5) or type custom query: ');

  let query: string;
  if (/^[1-5]$/.test(choice.trim())) {
    query = TEST_QUERIES[parseInt(choice) - 1].query;
  } else {
    query = choice;
  }

  const showPrompt = await prompt('\nShow system prompt? (y/n): ');

  await runAgentWithStreaming(query, showPrompt.toLowerCase() === 'y');
}

async function runComparisonDemo(): Promise<void> {
  console.log('\n' + '═'.repeat(70));
  console.log('  PROMPT STRATEGY COMPARISON');
  console.log('  Compare minimal, simple, and detailed prompts');
  console.log('═'.repeat(70));

  console.log('\nThis demo runs the same query with different prompt strategies:');
  console.log('  1. Minimal - Just "You are a weather assistant"');
  console.log('  2. Simple  - Basic instructions (recommended)');
  console.log('  3. Detailed - Verbose step-by-step instructions\n');

  console.log('Suggested queries for comparison:');
  console.log('  - "What was the weather yesterday in Tokyo?" (tests multi-step reasoning)');
  console.log('  - "Weather in Paris" (tests simple queries)\n');

  const query = await prompt('Enter query for comparison: ');

  await runPromptComparison(query);
}

async function runInteractiveMode(): Promise<void> {
  console.log('\n' + '═'.repeat(70));
  console.log('  INTERACTIVE MODE');
  console.log('  Chat with the ReAct agent');
  console.log('═'.repeat(70));

  console.log('\nSystem Prompt:');
  console.log('─'.repeat(50));
  console.log(SIMPLE_SYSTEM_PROMPT);
  console.log('─'.repeat(50));

  console.log('\nType "exit" to return to menu.\n');

  while (true) {
    const query = await prompt('You: ');

    if (!query.trim()) continue;
    if (['exit', 'quit', 'q'].includes(query.toLowerCase().trim())) break;

    await runAgentWithStreaming(query, false);
  }
}

async function showArchitectureExplanation(): Promise<void> {
  console.log('\n' + '═'.repeat(70));
  console.log('  REACT ARCHITECTURE EXPLAINED');
  console.log('═'.repeat(70));

  console.log(`
┌─────────────────────────────────────────────────────────────────────┐
│                        ReAct Pattern                                │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│   User Query                                                        │
│       │                                                             │
│       ▼                                                             │
│   ┌───────────────────────────────────────┐                         │
│   │           LLM (with tools)            │                         │
│   │                                       │                         │
│   │  Thought: "I need to get today's     │                         │
│   │           date first..."              │                         │
│   │                                       │                         │
│   │  Action:  get_current_date()         │◄────────┐               │
│   └───────────────────────────────────────┘         │               │
│       │                                             │               │
│       ▼                                             │               │
│   ┌───────────────────────────────────────┐         │               │
│   │         Tool Execution                │         │               │
│   │                                       │         │               │
│   │  Observation: {                       │         │               │
│   │    "current_date": "2025-01-04"      │         │               │
│   │  }                                    │         │ Loop until    │
│   └───────────────────────────────────────┘         │ complete      │
│       │                                             │               │
│       ▼                                             │               │
│   ┌───────────────────────────────────────┐         │               │
│   │           LLM (continues)             │         │               │
│   │                                       │         │               │
│   │  Thought: "Now I can calculate       │         │               │
│   │           yesterday = 2025-01-03"     │         │               │
│   │                                       │         │               │
│   │  Action:  get_historical_weather()   │─────────┘               │
│   └───────────────────────────────────────┘                         │
│       │                                                             │
│       ▼                                                             │
│   Final Response                                                    │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘

WHY REACT WORKS:
─────────────────
1. INTERLEAVED REASONING: LLM reasons after each observation
2. GROUNDED ACTIONS: Decisions based on real data, not hallucinations
3. SELF-CORRECTION: Can adjust strategy based on tool results
4. SIMPLE PROMPTS: Architecture handles reasoning; prompts just set context

COMPARISON TO MANUAL TOOL CALLING:
───────────────────────────────────
Old Approach (Section 1-2):          ReAct (Section 3):
─────────────────────────────────    ─────────────────────────────────
• Manual while loop for tools        • Automatic tool loop
• Complex prompts to guide LLM       • Simple prompts work fine
• No visible reasoning               • Visible Thought/Action/Obs
• Brittle multi-step handling        • Robust multi-step reasoning
`);

  await prompt('\nPress Enter to continue...');
}

// ============================================================================
// MAIN MENU
// ============================================================================

async function main(): Promise<void> {
  console.log('╔══════════════════════════════════════════════════════════════════╗');
  console.log('║          Section 3: ReAct Agent Demo (LangChain)                 ║');
  console.log('╚══════════════════════════════════════════════════════════════════╝\n');

  console.log('This demo shows the ReAct pattern: Reasoning + Acting');
  console.log('The agent thinks step-by-step and uses tools automatically.\n');

  while (true) {
    console.log('\n' + '─'.repeat(60));
    console.log('Select a demo:\n');
    console.log('  1. Single Query      - Run one query, see ReAct cycle');
    console.log('  2. Prompt Comparison - Compare minimal vs detailed prompts');
    console.log('  3. Interactive Mode  - Chat with the agent');
    console.log('  4. Architecture      - Learn how ReAct works');
    console.log('  5. Exit\n');

    const choice = await prompt('Enter choice (1-5): ');

    switch (choice.trim()) {
      case '1':
        await runSingleQueryDemo();
        break;
      case '2':
        await runComparisonDemo();
        break;
      case '3':
        await runInteractiveMode();
        break;
      case '4':
        await showArchitectureExplanation();
        break;
      case '5':
        console.log('\nGoodbye!\n');
        rl.close();
        return;
      default:
        console.log('Invalid choice. Please enter 1-5.');
    }
  }
}

main().catch(console.error);
