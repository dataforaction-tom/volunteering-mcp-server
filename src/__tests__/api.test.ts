import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { apiGet, ApiError, errorContent, jsonContent, API_BASE } from "../api.js";

// ---------------------------------------------------------------------------
// jsonContent
// ---------------------------------------------------------------------------

describe("jsonContent", () => {
  it("wraps data as JSON text content", () => {
    const result = jsonContent({ id: "123", label: "Test" });
    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe("text");
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed).toEqual({ id: "123", label: "Test" });
  });

  it("prepends summary when provided", () => {
    const result = jsonContent({ count: 5 }, "Found 5 results");
    expect(result.content[0].text).toMatch(/^Found 5 results\n\n/);
    const jsonPart = result.content[0].text.split("\n\n").slice(1).join("\n\n");
    expect(JSON.parse(jsonPart)).toEqual({ count: 5 });
  });

  it("handles empty objects", () => {
    const result = jsonContent({});
    expect(JSON.parse(result.content[0].text)).toEqual({});
  });

  it("handles arrays", () => {
    const result = jsonContent([1, 2, 3]);
    expect(JSON.parse(result.content[0].text)).toEqual([1, 2, 3]);
  });
});

// ---------------------------------------------------------------------------
// errorContent
// ---------------------------------------------------------------------------

describe("errorContent", () => {
  it("formats ApiError with API prefix", () => {
    const error = new ApiError("404 Not Found from /activity", 404);
    const result = errorContent(error);
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toBe("API error: 404 Not Found from /activity");
  });

  it("formats generic Error", () => {
    const result = errorContent(new Error("something broke"));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toBe("something broke");
  });

  it("formats non-Error values", () => {
    const result = errorContent("string error");
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toBe("string error");
  });

  it("formats null/undefined", () => {
    expect(errorContent(null).content[0].text).toBe("null");
    expect(errorContent(undefined).content[0].text).toBe("undefined");
  });
});

// ---------------------------------------------------------------------------
// ApiError
// ---------------------------------------------------------------------------

describe("ApiError", () => {
  it("stores status code", () => {
    const error = new ApiError("test", 503);
    expect(error.status).toBe(503);
    expect(error.name).toBe("ApiError");
    expect(error.message).toBe("test");
    expect(error).toBeInstanceOf(Error);
  });
});

// ---------------------------------------------------------------------------
// apiGet — mocked fetch
// ---------------------------------------------------------------------------

describe("apiGet", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it("builds URL with query params", async () => {
    let capturedUrl = "";
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    await apiGet("/activity_by_id", { id: "abc123" });
    expect(capturedUrl).toBe(`${API_BASE}/activity_by_id?id=abc123`);
  });

  it("returns parsed JSON on success", async () => {
    const payload = { "@id": "123", label: "Test Activity" };
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify(payload), { status: 200 });
    }) as typeof fetch;

    const result = await apiGet("/activity");
    expect(result).toEqual(payload);
  });

  it("throws ApiError on 4xx", async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response("Not found", { status: 404, statusText: "Not Found" });
    }) as typeof fetch;

    await expect(apiGet("/activity_by_id", { id: "bad" })).rejects.toThrow(ApiError);
    await expect(apiGet("/activity_by_id", { id: "bad" })).rejects.toThrow("404");
  });

  it("retries on 5xx and eventually succeeds", async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn(async () => {
      callCount++;
      if (callCount < 3) {
        return new Response("Server Error", { status: 500, statusText: "Internal Server Error" });
      }
      return new Response(JSON.stringify({ recovered: true }), { status: 200 });
    }) as typeof fetch;

    const promise = apiGet("/activity");
    await vi.runAllTimersAsync();
    const result = await promise;
    expect(result).toEqual({ recovered: true });
    expect(callCount).toBe(3);
  });

  it("throws after exhausting retries on 5xx", async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response("Down", { status: 503, statusText: "Service Unavailable" });
    }) as typeof fetch;

    const promise = apiGet("/activity");
    // Attach rejection handler before advancing timers to avoid unhandled rejection
    const assertion = expect(promise).rejects.toThrow(ApiError);
    await vi.runAllTimersAsync();
    await assertion;
    expect(globalThis.fetch).toHaveBeenCalledTimes(4); // 1 initial + 3 retries
  });

  it("retries on network errors", async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn(async () => {
      callCount++;
      if (callCount < 2) {
        throw new TypeError("fetch failed");
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const promise = apiGet("/activity");
    await vi.runAllTimersAsync();
    const result = await promise;
    expect(result).toEqual({ ok: true });
    expect(callCount).toBe(2);
  });

  it("does not retry on 4xx client errors", async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response("Bad request", { status: 400, statusText: "Bad Request" });
    }) as typeof fetch;

    await expect(apiGet("/activity")).rejects.toThrow(ApiError);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});
