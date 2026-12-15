import { describe, expect, it, vi } from "vitest";

import {
  AiHttpError,
  buildGeminiBody,
  createRateLimiter,
  extractGeminiText,
  generateWithGemini,
  getGeminiApiKey,
  parseGenerateInput,
  requireSupabaseUserId,
} from "../lib/gemini.server";

const ENV_MODEL = "gemini-3.5-flash-lite";

describe("Gemini key resolution", () => {
  it("prefers GEMINI_API_KEY and falls back to GOOGLE_API_KEY", () => {
    expect(getGeminiApiKey({ GEMINI_API_KEY: "gem-key", GOOGLE_API_KEY: "g" })).toBe(
      "gem-key",
    );
    expect(getGeminiApiKey({ GOOGLE_API_KEY: "g" })).toBe("g");
  });
});

describe("parseGenerateInput", () => {
  it("accepts a single prompt with the env default model", () => {
    const input = parseGenerateInput({ prompt: "Escreve um resumo" }, ENV_MODEL);
    expect(input.model).toBe(ENV_MODEL);
    expect(input.messages).toEqual([{ role: "user", content: "Escreve um resumo" }]);
  });

  it("accepts multi-turn messages and clamps generation config", () => {
    const input = parseGenerateInput(
      {
        messages: [
          { role: "user", content: "Olá" },
          { role: "model", content: "Olá! Como estás?" },
          { role: "user", content: "Resume o meu dia" },
        ],
        temperature: 99,
        maxOutputTokens: 999_999,
      },
      ENV_MODEL,
    );
    expect(input.temperature).toBe(2);
    expect(input.maxOutputTokens).toBe(4096);
    expect(input.messages.map((m) => m.role)).toEqual(["user", "model", "user"]);
  });

  it("rejects empty bodies, bad roles and non-free client models", () => {
    expect(() => parseGenerateInput({}, ENV_MODEL)).toThrowError(AiHttpError);
    expect(() =>
      parseGenerateInput({ messages: [{ role: "system", content: "x" }] }, ENV_MODEL),
    ).toThrowError(AiHttpError);
    expect(() =>
      parseGenerateInput(
        { prompt: "x", model: "gemini-4-carbon" },
        ENV_MODEL,
      ),
    ).toThrowError(expect.objectContaining({ code: "model_not_allowed" }));
  });

  it("limits oversized content", () => {
    expect(() =>
      parseGenerateInput({ prompt: "x".repeat(60_001) }, ENV_MODEL),
    ).toThrowError(AiHttpError);
  });
});

describe("buildGeminiBody / extractGeminiText", () => {
  it("maps messages and system instruction to the Gemini shape", () => {
    const input = parseGenerateInput(
      { system: "Sê breve.", prompt: "Oi" },
      ENV_MODEL,
    );
    const body = buildGeminiBody(input);
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "Oi" }] }]);
    expect(body.systemInstruction).toEqual({ parts: [{ text: "Sê breve." }] });
  });

  it("joins text parts and rejects empty candidates", () => {
    const ok = extractGeminiText({
      candidates: [{ content: { parts: [{ text: "A" }, { text: "B" }] } }],
    });
    expect(ok.text).toBe("AB");
    expect(() => extractGeminiText({ candidates: [] })).toThrowError(
      expect.objectContaining({ code: "upstream_empty" }),
    );
  });
});

describe("generateWithGemini", () => {
  it("sends the key in the header (never the URL) and parses the reply", async () => {
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toContain("/models/gemini-3.5-flash-lite:generateContent");
      expect(url).not.toContain("secret-key");
      const headers = init.headers as Record<string, string>;
      expect(headers["x-goog-api-key"]).toBe("secret-key");
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Feito" }] } }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const input = parseGenerateInput({ prompt: "oi" }, ENV_MODEL);
    const result = await generateWithGemini(input, { apiKey: "secret-key", fetchFn });
    expect(result.text).toBe("Feito");
    expect(result.model).toBe(ENV_MODEL);
  });

  it("maps upstream 429 to a friendly rate-limit error", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ error: "quota" }), { status: 429 }),
    ) as unknown as typeof fetch;
    const input = parseGenerateInput({ prompt: "oi" }, ENV_MODEL);
    await expect(
      generateWithGemini(input, { apiKey: "k", fetchFn }),
    ).rejects.toMatchObject({ status: 429, code: "rate_limited" });
  });
});

describe("requireSupabaseUserId", () => {
  const env = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "anon-key",
  };

  it("rejects requests without a bearer token", async () => {
    await expect(requireSupabaseUserId(null, { env })).rejects.toMatchObject({
      status: 401,
    });
  });

  it("validates the token against Supabase Auth and returns the user id", async () => {
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("https://example.supabase.co/auth/v1/user");
      const headers = init.headers as Record<string, string>;
      expect(headers.apikey).toBe("anon-key");
      expect(headers.Authorization).toBe("Bearer good-token");
      return new Response(JSON.stringify({ id: "user-1" }), { status: 200 });
    }) as unknown as typeof fetch;

    await expect(
      requireSupabaseUserId("Bearer good-token", { env, fetchFn }),
    ).resolves.toBe("user-1");
  });

  it("rejects a token Supabase refuses", async () => {
    const fetchFn = vi.fn(async () =>
      new Response("no", { status: 401 }),
    ) as unknown as typeof fetch;
    await expect(
      requireSupabaseUserId("Bearer bad", { env, fetchFn }),
    ).rejects.toMatchObject({ status: 401, code: "unauthorized" });
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit inside the window, then blocks", () => {
    const limiter = createRateLimiter(2, 60_000);
    expect(limiter.allow("u1", 0)).toBe(true);
    expect(limiter.allow("u1", 1_000)).toBe(true);
    expect(limiter.allow("u1", 2_000)).toBe(false);
    expect(limiter.allow("u2", 2_000)).toBe(true);
    expect(limiter.allow("u1", 61_000)).toBe(true);
  });
});
