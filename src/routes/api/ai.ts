import { createFileRoute } from "@tanstack/react-router";

import {
  AiHttpError,
  aiRateLimiter,
  generateWithGemini,
  getGeminiApiKey,
  parseGenerateInput,
  requireSupabaseUserId,
} from "../../lib/gemini.server";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function errorResponse(error: unknown): Response {
  if (error instanceof AiHttpError) {
    return json({ error: error.code, message: error.message }, error.status);
  }
  console.error("POST /api/ai failed", error);
  return json(
    { error: "internal_error", message: "Erro interno no servidor de IA." },
    500,
  );
}

// POST /api/ai — authenticated proxy to the owner's free Gemini key.
// Body: { prompt?: string, messages?: [{role:"user"|"model", content}],
//         system?: string, model?: string, temperature?: number,
//         maxOutputTokens?: number }
// Header: Authorization: Bearer <Supabase access_token>
// The GEMINI_API_KEY never leaves the server (Secrets/env only).
export const Route = createFileRoute("/api/ai")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const apiKey = getGeminiApiKey();
          if (!apiKey) {
            return json(
              {
                error: "ai_not_configured",
                message:
                  "GEMINI_API_KEY não configurada no servidor. Adiciona a chave do Google AI Studio nas Secrets do Lovable (ou no .env.local em dev).",
              },
              503,
            );
          }

          const userId = await requireSupabaseUserId(
            request.headers.get("authorization"),
          );
          if (!aiRateLimiter.allow(userId)) {
            return json(
              {
                error: "rate_limited",
                message: "Demasiados pedidos de IA. Espera um minuto e tenta de novo.",
              },
              429,
            );
          }

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            throw new AiHttpError(400, "invalid_json", "Corpo JSON inválido.");
          }

          const input = parseGenerateInput(body);
          const result = await generateWithGemini(input, {
            apiKey,
            signal: request.signal,
          });
          return json(result);
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
  },
});
