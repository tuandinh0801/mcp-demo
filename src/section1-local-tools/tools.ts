/**
 * Local Tool Definitions
 * Tools defined in OpenAI SDK format for direct use with the LLM client
 */

import type { ChatCompletionTool } from 'openai/resources/chat/completions';
import {
  getWeatherByCity,
  getWeatherByCoordinates,
  getWeatherDescription,
} from '../shared/weather-api.js';

/**
 * Tool definitions for the OpenAI SDK
 */
export const toolDefinitions: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather_by_city',
      description: 'Get the current weather for a city by its name',
      parameters: {
        type: 'object',
        properties: {
          city: {
            type: 'string',
            description: 'The city name (e.g., "Tokyo", "New York", "Berlin")',
          },
        },
        required: ['city'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_weather_by_coordinates',
      description: 'Get the current weather for a specific latitude and longitude',
      parameters: {
        type: 'object',
        properties: {
          latitude: {
            type: 'number',
            description: 'Latitude coordinate (-90 to 90)',
          },
          longitude: {
            type: 'number',
            description: 'Longitude coordinate (-180 to 180)',
          },
        },
        required: ['latitude', 'longitude'],
      },
    },
  },
];

/**
 * Execute a tool by name with given arguments
 */
export async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  switch (name) {
    case 'get_weather_by_city': {
      const { city } = args as { city: string };
      const result = await getWeatherByCity(city);

      if (!result) {
        return { error: `City "${city}" not found` };
      }

      const { location, weather } = result;
      return {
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
    }

    case 'get_weather_by_coordinates': {
      const { latitude, longitude } = args as { latitude: number; longitude: number };
      const weather = await getWeatherByCoordinates(latitude, longitude);

      return {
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
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
