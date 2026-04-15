/**
 * HTTP client for the Volunteering Open Data API.
 *
 * The API is a SPARQL-backed linked-data service that returns JSON-LD.
 * We request application/json and let the server handle framing.
 *
 * Includes retry with exponential backoff for transient failures and
 * structured logging to stderr (stdout is reserved for MCP transport).
 */

export const API_BASE = "https://api.volunteeringdata.io";

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500;

// ---------------------------------------------------------------------------
// Logging — stderr only (stdout is the MCP stdio transport)
// ---------------------------------------------------------------------------

type LogLevel = "info" | "warn" | "error";

function log(level: LogLevel, message: string, extra?: Record<string, unknown>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...extra,
  };
  process.stderr.write(JSON.stringify(entry) + "\n");
}

// ---------------------------------------------------------------------------
// Retry helpers
// ---------------------------------------------------------------------------

function isTransient(status: number): boolean {
  return status >= 500 || status === 429;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// HTTP client
// ---------------------------------------------------------------------------

export async function apiGet<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(path, API_BASE);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
  }

  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const delay = BASE_DELAY_MS * 2 ** (attempt - 1);
      log("warn", `Retry ${attempt}/${MAX_RETRIES} for ${path} after ${delay}ms`);
      await sleep(delay);
    }

    try {
      const response = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        const error = new ApiError(
          `${response.status} ${response.statusText} from ${path}${body ? `: ${body.slice(0, 200)}` : ""}`,
          response.status
        );

        // Only retry on transient errors
        if (isTransient(response.status) && attempt < MAX_RETRIES) {
          lastError = error;
          continue;
        }

        throw error;
      }

      if (attempt > 0) {
        log("info", `Succeeded on retry ${attempt} for ${path}`);
      }

      return (await response.json()) as T;
    } catch (error) {
      // Network errors (DNS, timeout, connection refused) are retryable
      if (!(error instanceof ApiError) && attempt < MAX_RETRIES) {
        lastError = error instanceof Error ? error : new Error(String(error));
        continue;
      }
      throw error;
    }
  }

  // Should not reach here, but satisfies TypeScript
  throw lastError ?? new Error(`Failed after ${MAX_RETRIES} retries: ${path}`);
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ---------------------------------------------------------------------------
// MCP response formatters
// ---------------------------------------------------------------------------

/** Standard error handler that returns MCP-friendly content. */
export function errorContent(error: unknown): { isError: true; content: [{ type: "text"; text: string }] } {
  const message =
    error instanceof ApiError
      ? `API error: ${error.message}`
      : error instanceof Error
        ? error.message
        : String(error);

  log("error", message);

  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

/** Format a JSON-LD response into readable text + raw JSON for the LLM. */
export function jsonContent(data: unknown, summary?: string) {
  const parts: string[] = [];
  if (summary) parts.push(summary);
  parts.push(JSON.stringify(data, null, 2));

  return {
    content: [{ type: "text" as const, text: parts.join("\n\n") }],
  };
}
