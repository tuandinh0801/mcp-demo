# MCP Demo

A TypeScript demo showing three approaches to tool integration with LLMs:

1. **Section 1: Local Tools** - Tools defined and executed locally with OpenAI SDK
2. **Section 2: MCP Server** - Tools exposed via Model Context Protocol (HTTP)
3. **Section 3: Prompt Engineering** - How prompts affect LLM tool usage behavior

All demos use the [Open-Meteo Weather API](https://open-meteo.com/) (free, no API key required).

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

# Section 3: Run prompt engineering demo
npm run dev:prompt-engineering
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
    ├── tools.ts                    # Extended tools (+ date, historical)
    ├── demo-runner.ts              # Comparison logic
    └── prompts/
        ├── tool-selection.ts       # Pattern 1 prompts
        ├── chain-of-thought.ts     # Pattern 2 prompts
        └── error-handling.ts       # Pattern 3 prompts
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

## Section 3: Prompt Engineering

This section demonstrates how different system prompts affect LLM behavior when using tools. It includes side-by-side comparisons to show the impact of prompt design.

### New Tools

| Tool | Description | Purpose |
|------|-------------|---------|
| `get_current_date` | Get current date/time | For calculating "yesterday", "last week" |
| `get_historical_weather` | Weather for past dates | Data from 1940 to 5 days ago |

### Pattern 1: Tool Selection

How prompts guide which tool the LLM picks:

```mermaid
flowchart LR
    Q["Weather in Paris?"]

    subgraph minimal["Minimal Prompt"]
        M[LLM decides freely]
    end

    subgraph guided["Guided Prompt"]
        G[Follow decision tree]
    end

    Q --> minimal --> R1[get_weather_by_city]
    Q --> guided --> R2[get_weather_by_city]

    style minimal fill:#ffcdd2
    style guided fill:#c8e6c9
```

### Pattern 2: Chain of Thought

Multi-step reasoning for complex queries like "What was the weather yesterday in Tokyo?"

```mermaid
sequenceDiagram
    participant User
    participant LLM
    participant T1 as get_current_date
    participant T2 as get_historical_weather

    User->>LLM: "Weather yesterday in Tokyo?"

    Note over LLM: Without CoT prompt:<br/>May guess dates or fail

    Note over LLM: With CoT prompt:<br/>Step-by-step reasoning

    LLM->>T1: get_current_date()
    T1-->>LLM: {date: "2024-01-15"}

    Note over LLM: Calculate: yesterday = 2024-01-14

    LLM->>T2: get_historical_weather({city: "Tokyo", date: "2024-01-14"})
    T2-->>LLM: {temp_max: 8, temp_min: 2, condition: "Clear"}

    LLM->>User: "Yesterday (Jan 14) in Tokyo was 2-8°C and clear."
```

### Pattern 3: Error Handling

Graceful handling of edge cases:

| Prompt Style | Behavior | User Experience |
|--------------|----------|-----------------|
| No Handling | Raw API errors | Confusing |
| Basic | Apologizes | Acceptable |
| Proactive | Validates first | Good |
| Graceful | Explains + suggests alternatives | Excellent |

### Example Output

```
╔════════════════════════════════════════════════════════════════╗
║  Query: "What was the weather yesterday in Tokyo?"             ║
╠════════════════════════════════════════════════════════════════╣
║  Prompt: noGuidance                                            ║
║  Tools: get_weather_by_city (guessed date)                     ║
║  Result: ❌ Gave today's weather, not yesterday's              ║
╠════════════════════════════════════════════════════════════════╣
║  Prompt: explicitCoT                                           ║
║  Tools: get_current_date → get_historical_weather              ║
║  Result: ✅ Correct historical weather for yesterday           ║
╚════════════════════════════════════════════════════════════════╝
```

### Run

```bash
npm run dev:prompt-engineering
```

Select from:
1. **Tool Selection** - Compare how prompts affect tool choice
2. **Chain of Thought** - Test multi-step reasoning
3. **Error Handling** - See graceful error patterns
4. **Interactive Mode** - Test custom prompts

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

| Aspect | Local Tools | MCP Server |
|--------|------------|------------|
| Architecture | Embedded in app | Standalone service |
| Tool Definition | OpenAI JSON Schema | MCP + Zod schemas |
| Discovery | Hardcoded in code | Dynamic via `listTools()` |
| Reusability | Single application | Any MCP client |
| Deployment | Monolithic | Microservices |
| Protocol | OpenAI Chat API | MCP over HTTP |

## Configuration

Create a `.env` file (copy from `.env.example`):

```env
LLM_API_BASE_URL=https://your-api-endpoint.com/v1
LLM_API_KEY=your-api-key
LLM_MODEL=claude-sonnet-4-5-20250929
```

## Dependencies

- `@modelcontextprotocol/sdk` - MCP TypeScript SDK
- `openai` - OpenAI SDK (compatible with other providers)
- `express` - HTTP server
- `zod` - Schema validation

---

## Learning Takeaways

After exploring this demo, you will understand:

### Architecture Patterns
- **Local Tools**: Best for simple apps, all-in-one deployment
- **MCP Server**: Best for reusable tools, microservices architecture

### Prompt Engineering
- **Tool Selection**: How prompts guide the LLM to choose the right tool
- **Chain of Thought**: Why step-by-step instructions improve multi-tool orchestration
- **Error Handling**: How to make LLMs handle edge cases gracefully

### Trade-offs
| More Detailed Prompts | Less Detailed Prompts |
|----------------------|----------------------|
| Better accuracy | Lower token cost |
| Predictable behavior | Faster responses |
| Higher token usage | May fail on edge cases |

### Best Practices
1. **Always provide tool descriptions** - Help the LLM understand when to use each tool
2. **Use chain-of-thought for multi-step tasks** - Break down complex queries
3. **Validate before calling** - Prevent errors rather than handle them
4. **Suggest alternatives on failure** - Always give users a path forward
