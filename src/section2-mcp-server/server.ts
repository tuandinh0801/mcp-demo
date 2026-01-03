/**
 * MCP Server Implementation
 * Exposes weather tools via the Model Context Protocol over HTTP
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express, { Request, Response } from 'express';
import { z } from 'zod';
import {
  getWeatherByCity,
  getWeatherByCoordinates,
  getWeatherDescription,
} from '../shared/weather-api.js';

/**
 * Create and configure the MCP server with weather tools
 */
export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'weather-mcp-server',
    version: '1.0.0',
  });

  // Tool 1: Get weather by city name
  server.registerTool(
    'get_weather_by_city',
    {
      title: 'Get Weather by City',
      description: 'Get the current weather for a city by its name',
      inputSchema: {
        city: z.string().describe('The city name (e.g., "Tokyo", "New York", "Berlin")'),
      },
    },
    async ({ city }) => {
      console.log(`[Tool] get_weather_by_city called with city: ${city}`);

      const result = await getWeatherByCity(city);

      if (!result) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: `City "${city}" not found` }),
            },
          ],
        };
      }

      const { location, weather } = result;
      const output = {
        city: location.name,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude,
        temperature_celsius: weather.current_weather.temperature,
        windspeed_kmh: weather.current_weather.windspeed,
        wind_direction: weather.current_weather.winddirection,
        weather_condition: getWeatherDescription(weather.current_weather.weathercode),
        is_daytime: weather.current_weather.is_day === 1,
        observation_time: weather.current_weather.time,
      };

      console.log(`[Tool] Result: ${JSON.stringify(output)}`);

      return {
        content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
      };
    }
  );

  // Tool 2: Get weather by coordinates
  server.registerTool(
    'get_weather_by_coordinates',
    {
      title: 'Get Weather by Coordinates',
      description: 'Get the current weather for a specific latitude and longitude',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('Latitude coordinate (-90 to 90)'),
        longitude: z
          .number()
          .min(-180)
          .max(180)
          .describe('Longitude coordinate (-180 to 180)'),
      },
    },
    async ({ latitude, longitude }) => {
      console.log(
        `[Tool] get_weather_by_coordinates called with lat: ${latitude}, lon: ${longitude}`
      );

      const weather = await getWeatherByCoordinates(latitude, longitude);

      const output = {
        latitude: weather.latitude,
        longitude: weather.longitude,
        timezone: weather.timezone,
        temperature_celsius: weather.current_weather.temperature,
        windspeed_kmh: weather.current_weather.windspeed,
        wind_direction: weather.current_weather.winddirection,
        weather_condition: getWeatherDescription(weather.current_weather.weathercode),
        is_daytime: weather.current_weather.is_day === 1,
        observation_time: weather.current_weather.time,
      };

      console.log(`[Tool] Result: ${JSON.stringify(output)}`);

      return {
        content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
      };
    }
  );

  return server;
}

/**
 * Start the HTTP server with MCP endpoint
 */
export function startHttpServer(port: number = 3000) {
  const app = express();
  app.use(express.json());

  // MCP endpoint
  app.post('/mcp', async (req: Request, res: Response) => {
    console.log(`[MCP] Received request: ${JSON.stringify(req.body).substring(0, 200)}...`);

    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  // Health check endpoint
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', server: 'weather-mcp-server', version: '1.0.0' });
  });

  // List available tools (convenience endpoint)
  app.get('/tools', (_req: Request, res: Response) => {
    res.json({
      tools: [
        {
          name: 'get_weather_by_city',
          description: 'Get the current weather for a city by its name',
          input: { city: 'string' },
        },
        {
          name: 'get_weather_by_coordinates',
          description: 'Get the current weather for specific coordinates',
          input: { latitude: 'number', longitude: 'number' },
        },
      ],
    });
  });

  app.listen(port, () => {
    console.log(`\nMCP Server running on http://localhost:${port}`);
    console.log(`  - MCP endpoint: POST http://localhost:${port}/mcp`);
    console.log(`  - Health check: GET  http://localhost:${port}/health`);
    console.log(`  - List tools:   GET  http://localhost:${port}/tools\n`);
  });

  return app;
}
