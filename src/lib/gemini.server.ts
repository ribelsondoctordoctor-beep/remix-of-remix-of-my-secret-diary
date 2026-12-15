// Server-only Gemini integration.
//
// The owner's Google AI Studio key (GEMINI_API_KEY) lives in Lovable Secrets /
// server env — never in browser code, never as a VITE_* variable. Callers hit
// POST /api/ai with their Supabase access token; this module validates the
// token, rate-limits per user and proxies to the Gemini Developer API.
//
// Free-tier note: prompts sent to the free tier may be used by Google to
// improve its products (see docs/gemini-ai.md). Only forward diary content
// the user explicitly asked the AI to process.

export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";

/** Models with a free tier in Google AI Studio (checked Dec 2026). */
export const GEMINI_FREE_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
] as const;

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MODEL_RE = /^[a-z0-9][a-z0-9.\-]*$/i;

const MAX_SYSTEM_CHARS = 2_000;
const MAX_MESSAGE_CHARS = 12_000;
const MAX_TOTAL_CHARS = 60_000;
const MAX_MESSAGES = 50;
const MAX_OUTPUT_TOKENS_CAP = 4_096;
const REQUEST_TIMEOUT_MS = 30_000;

export class AiHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AiHttpError";
    this.status = status;
    this.code = code;
  }
}

export interface AiMessage {
  role: "user" | "model";
  content: string;
}

export interface GenerateInput {
  system?: string | undefined;
  messages: AiMessage[];
  model: string;
  temperature: number;
  maxOutputTokens: number;
}

type EnvLike = Record<string, string | undefined>;

function readEnv(name: string): string | undefined {
  const fromProcess =
    typeof process !== "undefined" ? process.env?.[name] : undefined;
  if (fromProcess) return fromProcess;
  const fromMeta = (import.meta.env as EnvLike)[name];
  return fromMeta || undefined;
}

/** Owner key from Secrets/server env. GOOGLE_API_KEY is accepted as an alias. */
export function getGeminiApiKey(env: EnvLike = {}): string | undefined {
  return (
    env["GEMINI_API_KEY"] ||
    env["GOOGLE_API_KEY"] ||
    readEnv("GEMINI_API_KEY") ||
    readEnv("GOOGLE_API_KEY") ||
    undefined
  );
}

export function getGeminiEnvModel(env: EnvLike = {}): string {
  const configured =
    env["GEMINI_MODEL"] || readEnv("GEMINI_MODEL") || GEMINI_DEFAULT_MODEL;
  return MODEL_RE.test(configured) ? configured : GEMINI_DEFAULT_MODEL;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resolveModel(requested: unknown, envModel: string): string {
  if (requested === undefined) return envModel;
  if (typeof requested !== "string") {
    throw new AiHttpError(400, "invalid_input", "model tem de ser texto.");
  }
  const model = requested.trim().toLowerCase();
  if (!(GEMINI_FREE_MODELS as readonly string[]).includes(model)) {
    throw new AiHttpError(
      400,
      "model_not_allowed",
      `Modelo não permitido: ${model}. Usa um dos modelos free: ${GEMINI_FREE_MODELS.join(", ")}.`,
    );
  }
  return model;
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  field: string,
): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new AiHttpError(400, "invalid_input", `${field} tem de ser um número.`);
  }
  return Math.min(max, Math.max(min, value));
}

/** Validate/normalize the JSON body of POST /api/ai. */
export function parseGenerateInput(
  body: unknown,
  envModel: string = getGeminiEnvModel(),
): GenerateInput {
  if (!isRecord(body)) {
    throw new AiHttpError(400, "invalid_input", "Corpo JSON inválido.");
  }

  const rawSystem = body["system"];
  const rawPrompt = body["prompt"];
  const rawMessages = body["messages"];

  let system: string | undefined;
  if (rawSystem !== undefined) {
    if (typeof rawSystem !== "string" || rawSystem.length > MAX_SYSTEM_CHARS) {
      throw new AiHttpError(
        400,
        "invalid_input",
        `system tem de ser texto até ${MAX_SYSTEM_CHARS} caracteres.`,
      );
    }
    system = rawSystem.trim() || undefined;
  }

  let messages: AiMessage[] = [];
  if (rawPrompt !== undefined) {
    if (typeof rawPrompt !== "string" || !rawPrompt.trim()) {
      throw new AiHttpError(400, "invalid_input", "prompt vazio.");
    }
    messages = [{ role: "user", content: rawPrompt }];
  } else if (Array.isArray(rawMessages)) {
    if (rawMessages.length === 0 || rawMessages.length > MAX_MESSAGES) {
      throw new AiHttpError(
        400,
        "invalid_input",
        `messages tem de ter entre 1 e ${MAX_MESSAGES} itens.`,
      );
    }
    messages = rawMessages.map((item, index) => {
      if (!isRecord(item)) {
        throw new AiHttpError(400, "invalid_input", `messages[${index}] inválido.`);
      }
      const rawRole = item["role"];
      const rawContent = item["content"];
      const role =
        rawRole === "model" ? "model" : rawRole === "user" ? "user" : null;
      if (!role || typeof rawContent !== "string" || !rawContent.trim()) {
        throw new AiHttpError(
          400,
          "invalid_input",
          `messages[${index}] precisa de role (user|model) e content não vazio.`,
        );
      }
      if (rawContent.length > MAX_MESSAGE_CHARS) {
        throw new AiHttpError(
          400,
          "invalid_input",
          `messages[${index}] excede ${MAX_MESSAGE_CHARS} caracteres.`,
        );
      }
      return { role, content: rawContent };
    });
  }
  if (messages.length === 0) {
    throw new AiHttpError(
      400,
      "invalid_input",
      "Envia prompt (texto) ou messages (array) com o pedido.",
    );
  }
  const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
  if (totalChars > MAX_TOTAL_CHARS) {
    throw new AiHttpError(
      400,
      "invalid_input",
      `Pedido excede ${MAX_TOTAL_CHARS} caracteres no total.`,
    );
  }

  return {
    system,
    messages,
    model: resolveModel(body["model"], envModel),
    temperature: clampNumber(body["temperature"], 0.7, 0, 2, "temperature"),
    maxOutputTokens: Math.round(
      clampNumber(
        body["maxOutputTokens"],
        1024,
        1,
        MAX_OUTPUT_TOKENS_CAP,
        "maxOutputTokens",
      ),
    ),
  };
}

export function buildGeminiBody(input: GenerateInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    contents: input.messages.map((m) => ({
      role: m.role,
      parts: [{ text: m.content }],
    })),
    generationConfig: {
      temperature: input.temperature,
      maxOutputTokens: input.maxOutputTokens,
    },
  };
  if (input.system) {
    body["systemInstruction"] = { parts: [{ text: input.system }] };
  }
  return body;
}

interface GeminiResponseShape {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
  usageMetadata?: Record<string, unknown>;
}

export function extractGeminiText(json: unknown): { text: string; usage?: unknown } {
  const shape = json as GeminiResponseShape;
  const parts = shape?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((p) => p.text)
    .filter((t): t is string => typeof t === "string")
    .join("");
  if (!text.trim()) {
    throw new AiHttpError(
      502,
      "upstream_empty",
      "O Gemini devolveu uma resposta sem texto (pode ter bloqueado o pedido).",
    );
  }
  return { text, usage: shape.usageMetadata };
}

export interface GenerateResult {
  text: string;
  model: string;
  usage?: unknown;
}

export async function generateWithGemini(
  input: GenerateInput,
  opts: { apiKey: string; fetchFn?: typeof fetch; signal?: AbortSignal },
): Promise<GenerateResult> {
  const fetchFn = opts.fetchFn ?? fetch;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS);
  const onAbort = () => timeout.abort();
  opts.signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const response = await fetchFn(
      `${GEMINI_API_BASE}/models/${encodeURIComponent(input.model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": opts.apiKey,
        },
        body: JSON.stringify(buildGeminiBody(input)),
        signal: timeout.signal,
      },
    );
    if (!response.ok) {
      // Never forward the upstream body: it can echo request metadata.
      console.error(`Gemini generateContent failed with HTTP ${response.status}`);
      if (response.status === 429) {
        throw new AiHttpError(
          429,
          "rate_limited",
          "Limite free do Gemini atingido (429). Tenta de novo dentro de pouco.",
        );
      }
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        throw new AiHttpError(
          502,
          "upstream_rejected",
          "O Gemini rejeitou o pedido/chave. Verifica a GEMINI_API_KEY nas Secrets.",
        );
      }
      throw new AiHttpError(502, "upstream_error", "Falha ao contactar o Gemini.");
    }
    const json: unknown = await response.json();
    const { text, usage } = extractGeminiText(json);
    return { text, model: input.model, usage };
  } catch (error) {
    if (error instanceof AiHttpError) throw error;
    if (timeout.signal.aborted) {
      throw new AiHttpError(504, "upstream_timeout", "O Gemini demorou demasiado a responder.");
    }
    throw new AiHttpError(502, "upstream_error", "Falha ao contactar o Gemini.");
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onAbort);
  }
}

// --- Supabase bearer validation -------------------------------------------
//
// The legacy client keeps the Supabase session and sends its access token.
// The anon/publishable key is public by design (already in the legacy HTML)
// and RLS still protects the data; env overrides win when set.

const DEFAULT_SUPABASE_URL = "https://nxfmcrqorujuppoacshm.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "sb_publishable_gbULr7zK3CU6jGIDhLrVDg_uZD38tSq";

export function getSupabaseServerConfig(env: EnvLike = {}): {
  url: string;
  anonKey: string;
} {
  return {
    url: (env.SUPABASE_URL || readEnv("SUPABASE_URL") || DEFAULT_SUPABASE_URL).replace(
      /\/$/,
      "",
    ),
    anonKey:
      env.SUPABASE_ANON_KEY || readEnv("SUPABASE_ANON_KEY") || DEFAULT_SUPABASE_ANON_KEY,
  };
}

/** Returns the authenticated user id or throws 401. */
export async function requireSupabaseUserId(
  authorization: string | null,
  opts: { fetchFn?: typeof fetch; env?: EnvLike } = {},
): Promise<string> {
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new AiHttpError(
      401,
      "unauthorized",
      "Falta o token de sessão (Authorization: Bearer <access_token>).",
    );
  }
  const { url, anonKey } = getSupabaseServerConfig(opts.env);
  const fetchFn = opts.fetchFn ?? fetch;
  let response: Response;
  try {
    response = await fetchFn(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new AiHttpError(502, "auth_unavailable", "Não foi possível validar a sessão.");
  }
  if (!response.ok) {
    throw new AiHttpError(401, "unauthorized", "Sessão inválida ou expirada.");
  }
  const user: unknown = await response.json().catch(() => null);
  const id = isRecord(user) ? user.id : undefined;
  if (typeof id !== "string" || !id) {
    throw new AiHttpError(401, "unauthorized", "Sessão inválida ou expirada.");
  }
  return id;
}

// --- Per-user sliding-window rate limit -----------------------------------
// In-memory per isolate: dampens loops/abuse, it is not a global quota guard.

export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return {
    /** Returns true when the call is allowed. */
    allow(key: string, now: number = Date.now()): boolean {
      const cutoff = now - windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > cutoff);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      return true;
    },
  };
}

export const aiRateLimiter = createRateLimiter(20, 60_000);
