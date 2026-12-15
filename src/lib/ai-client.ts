// Browser-side caller for POST /api/ai (see docs/gemini-ai.md).
// The Gemini key stays on the server; the browser only sends the signed-in
// user's Supabase access token, exactly like the legacy app already does
// for Supabase requests.

export interface AiCallMessage {
  role: "user" | "model";
  content: string;
}

export interface AiCallInput {
  accessToken: string;
  /** Single-turn shortcut; use `messages` for multi-turn. */
  prompt?: string;
  messages?: AiCallMessage[];
  system?: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}

export interface AiCallResult {
  text: string;
  model: string;
  usage?: unknown;
}

export async function generateAiText(input: AiCallInput): Promise<AiCallResult> {
  const fetchFn = input.fetchFn ?? fetch;
  const response = await fetchFn("/api/ai", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${input.accessToken}`,
    },
    body: JSON.stringify({
      prompt: input.prompt,
      messages: input.messages,
      system: input.system,
      model: input.model,
      temperature: input.temperature,
      maxOutputTokens: input.maxOutputTokens,
    }),
    ...(input.signal ? { signal: input.signal } : {}),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data != null &&
      typeof data === "object" &&
      "message" in data &&
      typeof (data as { message: unknown }).message === "string"
        ? (data as { message: string }).message
        : `Falha no pedido de IA (HTTP ${response.status}).`;
    throw new Error(message);
  }
  return data as AiCallResult;
}
