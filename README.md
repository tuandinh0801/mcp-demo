# MCP Demo

A TypeScript demo showing three approaches to tool integration with LLMs:

1. **Section 1: Local Tools** - Tools defined and executed locally with OpenAI SDK
2. **Section 2: MCP Server** - Tools exposed via Model Context Protocol (HTTP)
3. **Section 3: ReAct Agent** - LangChain agent with automatic reasoning and tool orchestration

All demos use the [Open-Meteo Weather API](https://open-meteo.com/) (free, no API key required).


## Configuration

Create a `.env` file (copy from `.env.example`):

```env
LLM_API_BASE_URL=https://your-api-endpoint.com/v1
LLM_API_KEY=your-api-key
LLM_MODEL=claude-sonnet-4-5-20250929
```

## Quick Start

```bash
# Install dependencies
npm install

# Section 1: Run local tools demo (interactive chat with LLM)
npm run dev:local-tools

# Section 2: Start MCP server
npm run dev:mcp-server

# Section 2: Test MCP client (in another terminal)
npm run dev:mcp-client

# Section 3: Run ReAct agent demo
npm run dev:react-agent
```

## Project Structure

```
src/
├── shared/
│   └── weather-api.ts              # Open-Meteo API client (current + historical)
│
├── section1-local-tools/
│   ├── index.ts                    # Interactive demo entry point
│   ├── tools.ts                    # Tool definitions (OpenAI format)
│   └── llm-client.ts               # OpenAI-compatible client
│
├── section2-mcp-server/
│   ├── index.ts                    # Server entry point
│   ├── server.ts                   # MCP server with Express
│   └── client-example.ts           # Interactive MCP client
│
└── section3-prompt-engineering/
    ├── index.ts                    # Interactive demo menu
    └── react-agent.ts              # LangChain ReAct agent implementation
```

---

## Section 1: Local Tools

Tools are defined as JavaScript functions and passed to the OpenAI SDK. The LLM can call these tools, and we handle execution in-process.

### Sequence Diagram

```mermaid
sequenceDiagram
    participant User
    participant App as Local App
    participant LLM as LLM API
    participant Tool as Local Tool
    participant API as Weather API

    User->>App: "What's the weather in Tokyo?"

    Note over App: Tools are defined locally<br/>in OpenAI JSON Schema format

    App->>LLM: POST /chat/completions<br/>{messages, tools}

    Note over LLM: LLM decides to call tool

    LLM-->>App: {tool_calls: [{name: "get_weather_by_city", args: {city: "Tokyo"}}]}

    Note over App: App executes tool locally

    App->>Tool: executeTool("get_weather_by_city", {city: "Tokyo"})
    Tool->>API: GET /forecast?name=Tokyo
    API-->>Tool: {temperature: 15, condition: "Sunny"}
    Tool-->>App: {city: "Tokyo", temperature: 15, ...}

    App->>LLM: POST /chat/completions<br/>{messages + tool_result}

    LLM-->>App: "The weather in Tokyo is 15°C and sunny."

    App->>User: Display response
```

### Key Concepts

- **Embedded Architecture**: Tools live inside your application code
- **OpenAI Format**: Tools defined using JSON Schema in `tools` parameter
- **Local Execution**: Your app receives tool calls and executes them directly
- **Tight Coupling**: Tools are specific to this application

### Run

```bash
npm run dev:local-tools
```

Then type your weather questions interactively!

---

## Section 2: MCP Server

Tools are exposed via an HTTP server using the Model Context Protocol. The client discovers tools dynamically and routes LLM tool calls through the MCP server.

### Sequence Diagram

```mermaid
sequenceDiagram
    participant User
    participant Client as MCP Client
    participant LLM as LLM API
    participant Server as MCP Server
    participant API as Weather API

    Note over Server: Server starts and registers tools<br/>using Zod schemas

    User->>Client: Start client

    Client->>Server: Connect (HTTP Transport)
    Server-->>Client: Connection established

    Client->>Server: listTools()
    Server-->>Client: {tools: [{name: "get_weather_by_city", ...}]}

    Note over Client: Tools discovered dynamically!<br/>Convert to OpenAI format for LLM

    User->>Client: "What's the weather in Tokyo?"

    Client->>LLM: POST /chat/completions<br/>{messages, tools}

    Note over LLM: LLM decides to call tool

    LLM-->>Client: {tool_calls: [{name: "get_weather_by_city", args: {city: "Tokyo"}}]}

    Note over Client: Route tool call to MCP Server

    Client->>Server: callTool({name: "get_weather_by_city", args: {city: "Tokyo"}})

    Note over Server: Server executes tool

    Server->>API: GET /forecast?name=Tokyo
    API-->>Server: {temperature: 15, condition: "Sunny"}

    Server-->>Client: {content: [{type: "text", text: "{city: Tokyo, temp: 15}"}]}

    Client->>LLM: POST /chat/completions<br/>{messages + tool_result}

    LLM-->>Client: "The weather in Tokyo is 15°C and sunny."

    Client->>User: Display response
```

### Key Concepts

- **Service Architecture**: Tools run as a standalone HTTP service
- **MCP Protocol**: Standard protocol for tool discovery and invocation
- **Dynamic Discovery**: Client calls `listTools()` to find available tools at runtime
- **Loose Coupling**: Any MCP client can connect and use the tools
- **Zod Validation**: Input schemas defined with Zod for type safety
- **LLM Integration**: Client bridges LLM and MCP server - LLM decides, MCP executes

### Run

```bash
# Terminal 1: Start server
npm run dev:mcp-server

# Terminal 2: Test with interactive client (same as Section 1!)
npm run dev:mcp-client
```

Then type your weather questions interactively - just like Section 1!

### Endpoints

- `POST /mcp` - MCP protocol endpoint
- `GET /health` - Health check
- `GET /tools` - List available tools (convenience)

---

## Section 3: ReAct Agent

This section demonstrates the **ReAct (Reasoning + Acting)** pattern using LangChain. Instead of complex prompts to guide the LLM, we use an agent architecture that automatically handles multi-step reasoning.

### Key Insight

> **Simple prompts work well when the architecture handles reasoning.**

The ReAct pattern interleaves thinking and acting:
1. **Thought**: Agent reasons about what to do
2. **Action**: Agent calls a tool
3. **Observation**: Agent receives tool result
4. **Repeat** until task is complete

### ReAct Architecture

```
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
```

### Simple System Prompt

```typescript
const SIMPLE_SYSTEM_PROMPT = `You are a helpful weather assistant.

Available capabilities:
- Current weather for any city or coordinates
- Historical weather data (from 1940 to 5 days ago)

When asked about past dates (yesterday, last week, etc.):
1. First get the current date
2. Calculate the target date
3. Fetch historical weather

Always be helpful and explain the weather conditions clearly.`;
```

### Example Output

```
══════════════════════════════════════════════════════════════════════
  SYSTEM PROMPT
══════════════════════════════════════════════════════════════════════
You are a helpful weather assistant.
...
══════════════════════════════════════════════════════════════════════

User: What is the weather in Tokyo?

──────────────────────────────────────────────────────────────────────
Agent Reasoning (ReAct Cycle):
──────────────────────────────────────────────────────────────────────

[Step 1] ACTION: get_weather_by_city
  Args: {"city":"Tokyo"}
  OBSERVATION: {"city":"Tokyo","country":"Japan","temperature_celsius":2.5,...}

──────────────────────────────────────────────────────────────────────
Final Response:
──────────────────────────────────────────────────────────────────────
The current weather in Tokyo, Japan is:

- **Temperature:** 2.5°C (about 36.5°F)
- **Conditions:** Clear sky
- **Wind Speed:** 3.4 km/h (light winds)

It's a cold, clear night in Tokyo with very light winds!
──────────────────────────────────────────────────────────────────────
```

### Why ReAct Works

| Manual Tool Calling (Section 1-2) | ReAct Agent (Section 3) |
|----------------------------------|------------------------|
| Manual while loop for tools | Automatic tool loop |
| Complex prompts to guide LLM | Simple prompts work fine |
| No visible reasoning | Visible Thought/Action/Observation |
| Brittle multi-step handling | Robust multi-step reasoning |

### Demo Features

```bash
npm run dev:react-agent
```

Select from:
1. **Single Query** - Run one query, see the full ReAct cycle
2. **Prompt Comparison** - Compare minimal vs simple vs detailed prompts
3. **Interactive Mode** - Chat with the agent
4. **Architecture** - Learn how ReAct works

### Tools

| Tool | Description | Purpose |
|------|-------------|---------|
| `get_current_date` | Get current date/time | For calculating "yesterday", "last week" |
| `get_weather_by_city` | Get current weather | City name lookup |
| `get_weather_by_coordinates` | Get weather by lat/long | Precise location |
| `get_historical_weather` | Weather for past dates | Data from 1940 to 5 days ago |

---

## Architecture Comparison

```mermaid
flowchart TB
    subgraph section1["Section 1: Local Tools"]
        U1[User] --> A1[Application]
        A1 <--> L1[LLM API]
        A1 --> T1[Local Tools]
        T1 --> W1[Weather API]

        style A1 fill:#e1f5fe
        style T1 fill:#e1f5fe
    end

    subgraph section2["Section 2: MCP Server"]
        U2[User] --> C2[MCP Client]
        C2 <--> L2[LLM API]
        C2 <-->|MCP Protocol| S2[MCP Server]
        S2 --> T2[Tools]
        T2 --> W2[Weather API]

        style C2 fill:#e8f5e9
        style S2 fill:#fff3e0
        style T2 fill:#fff3e0
    end

    subgraph section3["Section 3: ReAct Agent"]
        U3[User] --> R3[ReAct Agent]
        R3 <-->|Automatic Loop| L3[LLM API]
        R3 --> T3[Tools]
        T3 --> W3[Weather API]

        style R3 fill:#f3e5f5
        style T3 fill:#f3e5f5
    end
```

---

## Available Tools

| Tool | Description | Input | Section |
|------|-------------|-------|---------|
| `get_weather_by_city` | Get current weather for a city | `{ city: string }` | 1, 2, 3 |
| `get_weather_by_coordinates` | Get current weather by coordinates | `{ latitude, longitude }` | 1, 2, 3 |
| `get_current_date` | Get current date/time | `{ timezone?: string }` | 3 |
| `get_historical_weather` | Get past weather (1940 to 5 days ago) | `{ city, start_date, end_date }` | 3 |

## Key Differences

| Aspect | Local Tools | MCP Server | ReAct Agent |
|--------|------------|------------|-------------|
| Architecture | Embedded in app | Standalone service | Agent pattern |
| Tool Handling | Manual loop | Manual loop | Automatic |
| Reasoning | In prompts | In prompts | Built-in |
| Multi-step | Manual orchestration | Manual orchestration | Automatic |
| Framework | OpenAI SDK | MCP SDK | LangChain |


## Dependencies

- `@modelcontextprotocol/sdk` - MCP TypeScript SDK
- `openai` - OpenAI SDK (compatible with other providers)
- `langchain` - LangChain framework for agents
- `@langchain/openai` - LangChain OpenAI integration
- `@langchain/core` - LangChain core utilities
- `express` - HTTP server
- `zod` - Schema validation

---

## Learning Takeaways

After exploring this demo, you will understand:

### Architecture Patterns
- **Local Tools**: Best for simple apps, all-in-one deployment
- **MCP Server**: Best for reusable tools, microservices architecture
- **ReAct Agent**: Best for complex multi-step tasks requiring reasoning

### Agent Patterns
- **ReAct**: Interleaved reasoning and acting for robust tool use
- **Simple Prompts**: Let the architecture handle complexity
- **Visible Reasoning**: See the agent's thought process

### Trade-offs
| Approach | Pros | Cons |
|----------|------|------|
| Manual Tool Loop | Full control, simple setup | Verbose code, brittle multi-step |
| ReAct Agent | Automatic reasoning, robust | Requires LangChain, more abstraction |

### Best Practices
1. **Use ReAct for multi-step tasks** - The architecture handles reasoning
2. **Keep prompts simple** - Don't over-engineer when using agents
3. **Show the reasoning** - Debugging is easier when you see Thought/Action/Observation
4. **Let the agent iterate** - It can recover from errors automatically
