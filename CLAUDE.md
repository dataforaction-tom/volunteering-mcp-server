# Volunteering MCP Server

MCP server wrapping the Volunteering Open Data API (https://api.volunteeringdata.io) for LLM tool access.

## Architecture

- `src/api.ts` — HTTP client with retry/backoff and structured logging (stderr)
- `src/index.ts` — MCP server registering 22 read-only tools
- Transport: stdio (stdout is the MCP channel, all logging goes to stderr)

## Commands

```bash
npm run build     # TypeScript → dist/
npm run start     # Run the MCP server
npm run dev       # Watch mode
npm test          # Run vitest
npm run test:watch # Vitest in watch mode
```

## Key patterns

- All tools share `READ_ONLY` annotations and use `handleApiCall()` for consistent error handling
- Geo tools reuse `geoSchema` and `geoParams()` — no duplication
- API client retries transient failures (5xx, 429, network errors) up to 3 times with exponential backoff
- Tests mock `globalThis.fetch` — no real API calls in test suite

## Adding a new tool

1. Add `server.registerTool(name, metadata, handler)` in the appropriate section of `src/index.ts`
2. Use `handleApiCall(path, params)` as the handler — it wraps try/catch + formatting
3. Use `READ_ONLY` for annotations (all tools are read-only queries)
4. Run `npm test && npm run build` to verify
