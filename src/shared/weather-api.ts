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

// ============================================================================
// Historical Weather API (for Section 3: Prompt Engineering)
// Uses Open-Meteo Archive API: https://open-meteo.com/en/docs/historical-weather-api
// ============================================================================

export interface HistoricalWeatherData {
  latitude: number;
  longitude: number;
  timezone: string;
  daily: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    weathercode: number[];
  };
}

export interface HistoricalWeatherError {
  error: boolean;
  reason: string;
}

/**
 * Get historical weather data for a date range
 * API supports dates from 1940-01-01 to approximately 5 days ago
 *
 * @param latitude - Latitude coordinate (-90 to 90)
 * @param longitude - Longitude coordinate (-180 to 180)
 * @param startDate - Start date in YYYY-MM-DD format
 * @param endDate - End date in YYYY-MM-DD format
 */
export async function getHistoricalWeather(
  latitude: number,
  longitude: number,
  startDate: string,
  endDate: string
): Promise<HistoricalWeatherData> {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${latitude}&longitude=${longitude}&start_date=${startDate}&end_date=${endDate}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode&timezone=auto`;

  const response = await fetch(url);
  const data = await response.json();

  if (data.error) {
    throw new Error(data.reason || 'Failed to fetch historical weather');
  }

  return data as HistoricalWeatherData;
}

/**
 * Get historical weather for a city by name
 */
export async function getHistoricalWeatherByCity(
  cityName: string,
  startDate: string,
  endDate: string
): Promise<{
  location: GeocodingResult;
  weather: HistoricalWeatherData;
} | null> {
  const location = await geocodeCity(cityName);
  if (!location) return null;

  const weather = await getHistoricalWeather(
    location.latitude,
    location.longitude,
    startDate,
    endDate
  );
  return { location, weather };
}

/**
 * Validate if a date is within the historical API range
 * Returns null if valid, or an error message if invalid
 */
export function validateHistoricalDateRange(
  startDate: string,
  endDate: string
): string | null {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const now = new Date();
  const minDate = new Date('1940-01-01');
  const maxDate = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000); // 5 days ago

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return 'Invalid date format. Use YYYY-MM-DD.';
  }

  if (start < minDate) {
    return `Start date must be after 1940-01-01. Historical data is only available from 1940.`;
  }

  if (end > maxDate) {
    return `End date must be at least 5 days ago (before ${maxDate.toISOString().split('T')[0]}). Recent data has a processing delay.`;
  }

  if (start > end) {
    return 'Start date must be before or equal to end date.';
  }

  return null; // Valid
}
