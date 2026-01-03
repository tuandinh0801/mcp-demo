/**
 * MCP Client Example
 * Demonstrates how to connect to an MCP server and call tools interactively
 * Uses an LLM to interpret user queries and decide which tools to call
 */

import * as readline from 'readline';
import OpenAI from 'openai';
import 'dotenv/config';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { ChatCompletionMessageParam, ChatCompletionTool } from 'openai/resources/chat/completions';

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

// LLM Client
const llmClient = new OpenAI({
  baseURL: process.env.LLM_API_BASE_URL,
  apiKey: process.env.LLM_API_KEY,
});
const MODEL = process.env.LLM_MODEL || 'claude-sonnet-4-5-20250929';

// Convert MCP tools to OpenAI format
function mcpToolsToOpenAI(mcpTools: Array<{ name: string; description?: string; inputSchema?: unknown }>): ChatCompletionTool[] {
  return mcpTools.map((tool) => ({
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description || '',
      parameters: (tool.inputSchema as Record<string, unknown>) || { type: 'object', properties: {} },
    },
  }));
}

async function chat(
  userQuery: string,
  messages: ChatCompletionMessageParam[],
  mcpClient: Client,
  tools: ChatCompletionTool[]
) {
  messages.push({ role: 'user', content: userQuery });

  // Initial LLM call with tool definitions
  let response = await llmClient.chat.completions.create({
    model: MODEL,
    messages,
    tools,
  });

  let assistantMessage = response.choices[0].message;

  // Tool calling loop - handle tool calls until we get a final response
  while (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
    console.log(`\n[LLM requested ${assistantMessage.tool_calls.length} tool call(s) via MCP]`);

    // Add assistant's message with tool calls to conversation
    messages.push(assistantMessage);

    // Execute each tool call via MCP server
    for (const toolCall of assistantMessage.tool_calls) {
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments);

      console.log(`  → MCP callTool: ${toolName}(${JSON.stringify(toolArgs)})`);

      try {
        // Call tool via MCP server
        const result = await mcpClient.callTool({
          name: toolName,
          arguments: toolArgs,
        });

        // Extract text content from MCP response
        const textContent = (result.content as Array<{ type: string; text: string }>)
          .filter((c) => c.type === 'text')
          .map((c) => c.text)
          .join('\n');

        console.log(`  ← MCP Result: ${textContent}`);

        // Add tool result to conversation
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: textContent,
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.log(`  ← MCP Error: ${errorMessage}`);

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
      tools,
    });

    assistantMessage = response.choices[0].message;
  }

  // Add assistant response to messages
  messages.push(assistantMessage);

  return { response: assistantMessage.content, usage: response.usage };
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║           Section 2: MCP Server Demo                         ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  console.log('This demo shows how tools are called via MCP server.');
  console.log('The LLM decides which MCP tools to call based on your question.\n');

  // Connect to the MCP server
  console.log('Connecting to MCP server at http://localhost:3000/mcp ...\n');

  const transport = new StreamableHTTPClientTransport(
    new URL('http://localhost:3000/mcp')
  );

  const mcpClient = new Client({
    name: 'weather-demo-client',
    version: '1.0.0',
  });

  try {
    await mcpClient.connect(transport);
    console.log('✓ Connected to MCP server\n');
  } catch (error) {
    console.error('✗ Failed to connect. Is the MCP server running?');
    console.error('  Start it with: npm run dev:mcp-server\n');
    rl.close();
    process.exit(1);
  }

  // Discover tools from MCP server
  console.log('─'.repeat(60));
  console.log('Discovering tools from MCP server...\n');

  const toolsResponse = await mcpClient.listTools();
  const mcpTools = toolsResponse.tools;

  console.log('Available MCP tools:');
  mcpTools.forEach((tool) => {
    console.log(`  • ${tool.name}: ${tool.description}`);
  });

  // Convert MCP tools to OpenAI format for the LLM
  const openAITools = mcpToolsToOpenAI(mcpTools);

  console.log(`\nUsing model: ${MODEL}`);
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
      break;
    }

    try {
      const { response, usage } = await chat(userInput, messages, mcpClient, openAITools);
      console.log(`\nAssistant: ${response}`);

      if (usage) {
        console.log(`\n[Tokens: ${usage.total_tokens}]`);
      }
    } catch (error) {
      console.error('\nError:', error instanceof Error ? error.message : error);
    }
  }

  // Close connection
  console.log('\n' + '─'.repeat(60));
  await mcpClient.close();
  console.log('✓ MCP Client disconnected\n');
  rl.close();
}

main().catch(console.error);
