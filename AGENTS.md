<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## My Secret Diary
- The original imported app lives in public/legacy/index.html and is shown by / in an iframe until the restructure; why: bring it over unchanged first.
- Backend is the user's existing Supabase project (key in the legacy HTML), not Lovable Cloud; why: user's choice to keep existing users and data.
- Service worker registration is disabled in the legacy copy; why: service workers break Lovable previews.
- Legacy functional audits use intercepted HTTP responses and synthetic browser media in tests/legacy-audit.py; why: exercise the imported UI without changing external users or diary data, while keeping real-server verification separate.
- Keep legacy offline databases and pending operations scoped to the authenticated user, reject stale asynchronous continuations, and never adopt unidentified legacy cache/outbox rows automatically; why: prevent cross-account disclosure and sending while preserving old local data for deliberate recovery.
- Stop microphone tracks and release media when locking, leaving a diary or signing out; why: recordings must not continue or attach to another diary after navigation.
- Confirm the authenticated diary-deletion RPC before removing storage objects and retain account-bound cleanup jobs on failure; why: a failed SQL operation must not destroy attachments, and external storage permissions may require separate cleanup.
- Bind diary reads, forms, media and realtime callbacks to a navigation generation; why: late responses must not restore a previous diary, even after returning to the same ID.
- Validate online identity and membership before opening cached diaries or sending their queue; quarantine revoked sends and remove only that diary's readable local copies, keeping deliberate deletion cleanup account-bound; why: local session and role snapshots are not current access authority.
- Keep legacy readers and fonts in public/legacy/vendor with source/license notes; why: local reading must not depend on external CDNs.
- Only the root web shell registers the generated PWA worker with preview guards; cache app resources and same-origin navigations, never authenticated API responses; why: offline installation must preserve account privacy and preview safety.
- Package the browser-only legacy app with scripts/prepare-native.mjs for Capacitor, never SSR output or a remote server.url; why: Android needs local launch assets while the web app retains TanStack routing.
- The desktop app (electron/, built by scripts/build-desktop.mjs) serves the same native-dist files over a loopback address and grants permissions only to that origin; never load a remote site or change the product name; why: offline launch, and saved local data is tied to that address.
- .github/workflows/build-apps.yml builds the Android APK and desktop apps; signing keys come only from repository secrets, never from files in the repository; why: anyone with the repository must not be able to sign updates.
- Gallery thumbnails use their own object-URL map, built only from files already saved on the device, and are released through the clearMedia wrapper; why: closing a viewer must not break the grid, and locking or leaving must not keep images in memory.
- Gemini runs server-side only: POST /api/ai (src/routes/api/ai.ts + src/lib/gemini.server.ts) reads GEMINI_API_KEY from Lovable Secrets/server env, requires a valid Supabase bearer token and rate-limits per user; why: the owner's free AI Studio key must never reach browser code or a VITE_* variable, and an unauthenticated proxy would let anyone burn the quota. Free-tier prompts may be used by Google to improve its products (docs/gemini-ai.md), so only forward diary text the user explicitly asked AI to process.
