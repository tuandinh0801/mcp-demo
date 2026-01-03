/**
 * Open-Meteo Weather API Client
 * Free weather API - no API key required
 * https://open-meteo.com/
 */

export interface WeatherData {
  latitude: number;
  longitude: number;
  timezone: string;
  current_weather: {
    time: string;
    temperature: number;
    windspeed: number;
    winddirection: number;
    is_day: number;
    weathercode: number;
  };
}

export interface GeocodingResult {
  name: string;
  latitude: number;
  longitude: number;
  country: string;
}

interface GeocodingApiResponse {
  results?: Array<{
    name: string;
    latitude: number;
    longitude: number;
    country: string;
  }>;
}

/**
 * Get coordinates from city name using Open-Meteo Geocoding API
 */
export async function geocodeCity(cityName: string): Promise<GeocodingResult | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1`;
  const response = await fetch(url);
  const data: GeocodingApiResponse = await response.json();

  if (data.results && data.results.length > 0) {
    const result = data.results[0];
    return {
      name: result.name,
      latitude: result.latitude,
      longitude: result.longitude,
      country: result.country,
    };
  }
  return null;
}

/**
 * Get current weather by coordinates
 */
export async function getWeatherByCoordinates(
  latitude: number,
  longitude: number
): Promise<WeatherData> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`;
  const response = await fetch(url);
  return response.json();
}

/**
 * Get weather by city name (combines geocoding + weather lookup)
 */
export async function getWeatherByCity(cityName: string): Promise<{
  location: GeocodingResult;
  weather: WeatherData;
} | null> {
  const location = await geocodeCity(cityName);
  if (!location) return null;

  const weather = await getWeatherByCoordinates(location.latitude, location.longitude);
  return { location, weather };
}

/**
 * Convert WMO weather code to human-readable description
 * https://open-meteo.com/en/docs#weathervariables
 */
export function getWeatherDescription(code: number): string {
  const descriptions: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    56: 'Light freezing drizzle',
    57: 'Dense freezing drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    66: 'Light freezing rain',
    67: 'Heavy freezing rain',
    71: 'Slight snow',
    73: 'Moderate snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Slight rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    85: 'Slight snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with slight hail',
    99: 'Thunderstorm with heavy hail',
  };
  return descriptions[code] || 'Unknown';
}
