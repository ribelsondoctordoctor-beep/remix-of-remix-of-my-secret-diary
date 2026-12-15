# Gemini (chave própria, free tier)

O projeto pode chamar o Gemini com a **chave do Google AI Studio do dono**,
sem credits do gateway Lovable. A chave entra **uma vez** nas Secrets e só o
servidor a lê. Não há nenhuma UI de IA nova por defeito — esta página é a
infraestrutura para as próximas funcionalidades.

## Cadastrar a chave

### Produção (Lovable)

1. No editor Lovable do projeto, abre **Secrets** e adiciona:
   - `GEMINI_API_KEY` = a chave criada em https://aistudio.google.com/api-keys
2. Opcional: `GEMINI_MODEL` para trocar o modelo por omissão
   (hoje: `gemini-3.5-flash-lite`).
3. Publica — o servidor (`src/server.ts` / Nitro) lê a variável com
   `process.env`, código em `src/lib/gemini.server.ts`.

`SUPABASE_URL` / `SUPABASE_ANON_KEY` são opcionais: têm por omissão os valores
públicos que já estão no HTML legacy (a publishable key não é segredo; o RLS
protege os dados). Só define overrides se o projeto Supabase mudar.

### Dev local

Copia `.env.example` para `.env.local` (já está no `.gitignore`) e preenche
`GEMINI_API_KEY=...`, depois `bun run dev`.

## Regras de segurança (não negociáveis)

- **Nunca** `VITE_GEMINI_API_KEY` nem a chave em `src/`, `public/legacy/`,
  `localStorage` ou em commits: o Vite embute variáveis `VITE_*` no JS público
  e qualquer pessoa extrai a chave do DevTools.
- **Nunca** cola a chave em chats, issues ou GitHub. Se vazar, revoga-a no
  AI Studio e emite outra.
- Na Google Cloud Console, restringe a chave à API *Generative Language API*.
- O endpoint exige login: sem token Supabase válido ninguém queima a tua cota.
  Há ainda um limite de 20 pedidos/minuto por utilizador no servidor.

### Privacidade do free tier — lê antes de enviar conteúdo do diário

Nos termos atuais, o conteúdo enviado no **free tier pode ser usado pela
Google para melhorar os seus produtos**. Num diário secreto, só encaminha para
o Gemini texto que o utilizador pediu explicitamente para a IA tratar
(ex.: "resume este texto", "sugere um título") — nunca o diário inteiro por
omissão, e mostra sempre o resultado antes de guardar.

## Endpoint

`POST /api/ai` (rota em `src/routes/api/ai.ts`)

Headers: `Authorization: Bearer <Supabase access_token>`

Body (um de `prompt` ou `messages`):

```json
{
  "prompt": "Resume este texto em 3 linhas: ...",
  "system": "Responde em português, de forma breve."
}
```

```json
{
  "messages": [
    { "role": "user", "content": "Olá" },
    { "role": "model", "content": "Olá! Como estás?" },
    { "role": "user", "content": "Continua a conversa" }
  ],
  "model": "gemini-3.8-flash",
  "temperature": 0.8,
  "maxOutputTokens": 1024
}
```

Resposta `200`: `{ "text": "...", "model": "...", "usage": { ... } }`

Erros: `401` sem sessão válida · `400` input inválido (incl. modelo fora da
lista free) · `429` limite por minuto ou cota free esgotada · `503`
`GEMINI_API_KEY` por configurar · `502` falha do upstream.

Modelos permitidos (free tier verificado em dez/2026):
`gemini-3.5-flash-lite` (omissão), `gemini-3.8-flash`,
`gemini-2.5-flash-lite`, `gemini-2.5-flash`.
A lista muda com o tempo — se um modelo for descontinuado, troca
`GEMINI_MODEL` nas Secrets/chamada sem tocar no código.

No browser (React ou legacy), usa o helper `generateAiText` de
`src/lib/ai-client.ts`, passando o `access_token` da sessão Supabase que o
legacy já tem — ou faz o mesmo `fetch` diretamente para `/api/ai`.

## Nota sobre o gateway Lovable

O `AGENTS.md` (bloco Lovable) manda manter chamadas de IA no gateway Lovable.
Esta integração é a exceção pedida pelo dono (chave própria free) — para
formalizar no projeto, ajusta essa instrução no editor Lovable.
