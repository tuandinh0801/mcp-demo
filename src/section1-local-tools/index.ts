/**
 * Section 1: Local Tools Demo
 *
 * This demo shows how to use tools directly with an LLM client.
 * Tools are defined as JavaScript functions and passed to the OpenAI SDK.
 * The LLM can call these tools, and we handle the execution locally.
 */

import * as readline from 'readline';
import { llmClient, MODEL } from './llm-client.js';
import { toolDefinitions, executeTool } from './tools.js';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';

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

async function chat(userQuery: string, messages: ChatCompletionMessageParam[]) {
  messages.push({ role: 'user', content: userQuery });

  // Initial LLM call with tool definitions
  let response = await llmClient.chat.completions.create({
    model: MODEL,
    messages,
    tools: toolDefinitions,
  });

  let assistantMessage = response.choices[0].message;

  // Tool calling loop - handle tool calls until we get a final response
  while (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
    console.log(`\n[LLM requested ${assistantMessage.tool_calls.length} tool call(s)]`);

    // Add assistant's message with tool calls to conversation
    messages.push(assistantMessage);

    // Execute each tool call
    for (const toolCall of assistantMessage.tool_calls) {
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments);

      console.log(`  → Calling: ${toolName}(${JSON.stringify(toolArgs)})`);

      try {
        const result = await executeTool(toolName, toolArgs);
        console.log(`  ← Result: ${JSON.stringify(result)}`);

        // Add tool result to conversation
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.log(`  ← Error: ${errorMessage}`);

        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify({ error: errorMessage }),
        });
      }
    }

    // Continue the conversation with tool results
    response = await llmClient.chat.completions.create({
      model: MODEL,
      messages,
      tools: toolDefinitions,
    });

    assistantMessage = response.choices[0].message;
  }

  // Add assistant response to messages
  messages.push(assistantMessage);

  return { response: assistantMessage.content, usage: response.usage };
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║           Section 1: Local Tools Demo                        ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  console.log('This demo shows how to use tools directly with an LLM client.');
  console.log('Tools are defined locally and executed in-process.\n');
  console.log(`Using model: ${MODEL}`);
  console.log('Available tools: get_weather_by_city, get_weather_by_coordinates\n');
  console.log('Type "exit" or "quit" to end the session.\n');
  console.log('─'.repeat(60));

  const messages: ChatCompletionMessageParam[] = [
    {
      role: 'system',
      content:
        'You are a helpful weather assistant. Use the available tools to get current weather information. Provide concise, friendly responses.',
    },
  ];

  while (true) {
    const userInput = await prompt('\nYou: ');

    if (!userInput.trim()) {
      continue;
    }

    if (['exit', 'quit', 'q'].includes(userInput.toLowerCase().trim())) {
      console.log('\nGoodbye!\n');
      break;
    }

    try {
      const { response, usage } = await chat(userInput, messages);
      console.log(`\nAssistant: ${response}`);

      if (usage) {
        console.log(`\n[Tokens: ${usage.total_tokens}]`);
      }
    } catch (error) {
      console.error('\nError:', error instanceof Error ? error.message : error);
    }
  }

  rl.close();
}

main().catch(console.error);
