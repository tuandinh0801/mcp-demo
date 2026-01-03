/**
 * Section 2: MCP Server Demo - Entry Point
 *
 * This demo shows how to expose tools via an MCP HTTP server.
 * The MCP protocol allows any compatible client to discover and use the tools.
 */

import { startHttpServer } from './server.js';

console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║           Section 2: MCP Server Demo                         ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

console.log('This demo shows how to expose tools via an MCP HTTP server.');
console.log('The MCP protocol allows any compatible client to discover and use the tools.\n');
console.log('Available tools:');
console.log('  • get_weather_by_city      - Get weather for a city by name');
console.log('  • get_weather_by_coordinates - Get weather by lat/long\n');
console.log('─'.repeat(60));

startHttpServer(3000);

console.log('─'.repeat(60));
console.log('\nTo test the server, run in another terminal:');
console.log('  npm run dev:mcp-client\n');
