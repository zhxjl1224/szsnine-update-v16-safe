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

## Project rules
- TaskVideo decodes before play, delays inline controls until play and renews on wake with bounded retries. Why: avoid silent black previews.
- Canvas saves editable drafts and task IDs; owned image access renews retained results by task ID. Why: reopen editing and recover previews without deleting history.
- Remote image downloads use authenticated task-checked short-lived capabilities and a same-origin streaming attachment route; local blobs stay local. Why: avoid browser CORS failures without creating an open proxy or changing upload/video/billing paths.
- Channel B manual balance uses raw upstream cost snapshots and transactional task-insert/refund triggers with durable receipts; manual replacement uses revision checks. Why: shared web/canvas/API paths must not double-debit or overwrite concurrent spending; it is an estimate of site-only upstream available credits, not a provider balance API.
- Keep card archives durable and receipts atomic; why: preserve recovery and prove credited amounts.
- Persist per-user dismissed review fingerprints. Why: only unseen model changes should reopen notices.
- Channel diagnostics: admin-only reads, bounded timeouts, redacted errors, provider read endpoints only, every channel (A, B, C, Muse) probed. Why: no credential leaks or credit spend.
- Channel-specific (B, C, D), Qora server, refund, pricing and model-review rules live in `src/lib/AGENTS.md`.
- Reference upload lists share ReferenceRail with horizontal scrollbars; pointer feedback is CSS-only on existing controls, independent of cover media. Why: interaction must remain when decorative media is removed without changing provider values or reference contracts.
- Prompt references use atomic Tiptap inline nodes in ReferencePrompt and serialize through shared reference-mentions helpers to plain text; uploaded IDs and provider payload mapping remain separate. Why: removable preview chips must preserve editing and never change source-specific upload contracts.
- Extract local video poster frames once in the browser and share the image with upload cards, prompt chips and the mention picker; keep media URLs and provider IDs separate. Videos whose picture the browser cannot decode get a local ffmpeg.wasm H.264 preview (`video-preview.ts`); the original file is still uploaded. Why: paused video elements cannot reliably display thumbnail frames, and HEVC phone videos play audio-only in many browsers.
- User credit changes (charge/refund) only via service-role RPCs `charge_credits`/`add_credits`; users can only add credits through the `redeem_code` RPC.
- Owner bootstrap is complete; the signup trigger only creates profiles and never assigns administrator roles. Why: later signups must not gain admin even if the existing owner role is removed.
- Username credentials use the shared username-auth module and deterministic UTF-16 hex domains; the signup trigger validates this mapping and uniquely stores normalized profile usernames, so anonymous clients never need email lookups.
- Registration goes through the `registerUser` server function, which creates already-confirmed accounts with the admin client; the browser then signs in with password. Why: username-only users have no inbox, and this avoids depending on the hosted auto-confirm setting.
- Model grouping infers series/version from upstream names (`inferFromName`), route-ID tables only as fallback; billing uses the upstream field. Why: new models group without code changes.
- API-source selection is owned by the create page, included in model query keys and persisted on generations; `modelsForChannel` isolates source-tagged models. Why: switching sources must not submit or poll through another source's API.
- Local video/audio references use authenticated FormData server functions, shared media rules and source-specific asset uploads; creation maps typed media IDs to each provider's contract. Why: avoid base64 inflation and respect provider/model format and count limits.
- Retry interrupted local reference uploads at most once through media-upload; never apply that retry to paid generation calls. Why: transient transport failures should not discard a generated clip or risk duplicate paid tasks.
- Media editing copies audio packets first, with serialized FFmpeg fallback; dialogs use original Files and remove metadata. Replace provider references only after the new clip uploads. Why: fast audio processing preserves quality and recovery.
- Upload busy states are independent per media kind; shared useUploadProgress auto-dismisses completion and clears it on removal/context changes; XHR preserves Start auth/serialization and reserves 100% for acceptance. Why: progress must not leak between media kinds or linger after completion.
- Task reuse saves originals/previews/chips and remaps IDs; set mode before upload lists; retain legacy fallback. Why: mode resets must not erase restored images.
- Creation pages keep account-scoped binary drafts in IndexedDB and prompt metadata locally; preview URLs stay session-only, uploads use three workers. Why: refresh restores originals without changing provider contracts.
- Translate atomic filename chips to ordered Qora tokens only on submission, rejecting removed IDs before charging. Why: preserve visible names while resolving upstream references.
- Queue reads are independent of upstream polling; refresh every submission outcome and release editing before local snapshot copying. Why: slow or failed submissions stay visible.
- Announcements use settings with role-checked writes and shared header reads. Why: one site-wide notice.
- Administrator credit adjustments use the existing atomic service-role add_credits RPC after role and target validation; dispatch account-credits-updated for profile refresh. Why: prevent silent failures and stale self-balances without touching provider billing.

- Model/channel switches keep references via `planCarry` (reference mode first, drop only rejected items and chips, re-upload originals). Why: provider IDs are source-specific.
- `/canvas` projects persist metadata in IndexedDB; new uploads use authenticated FormData staging in the existing private task-reference bucket and nodes store only signed URLs, with legacy blob reads retained. Why: avoid Base64 inflation while restoring projects without new billing paths.
- Canvas composer reference uploads use the editor's shared local file picker and add edges to the requesting node. Why: direct uploads and drag connections must use the same reference and provider submission paths.
- Canvas generation placeholders are pointer-transparent above the edit button; completed media retains its interactions. Why: image and video node centers must open the composer without decorative icons intercepting clicks.
- Canvas output frame adaptation uses decoded media dimensions in GenShell and shared canvas-preview classification; ports use measured node height. Why: both image/video results adapt without changing generation parameters or detaching edges.
- Canvas dependencies use canvas-graph helpers and resolve references from current outputs, including empty-URL placeholders blocked before submission. Why: upstream additions and reverse drags preserve dependency direction without paid auto-generation.
- Video creation and canvas share VideoDuration, indexing the model's exact supported durations rather than interpolating seconds. Why: sliding must preserve provider minima, maxima and discrete tiers without changing billing.
- Owner channel alerts: the `channel-watch` 10-minute cron runs `runChannelWatch`, opening one admin-only alert per ongoing outage/low balance and auto-resolving on recovery; upstream dashboard URLs are deliberately not stored. Why: owner learns which channel failed without exposing upstream identity.
- Undecodable videos (H.265) get a cached browser H.264 preview (`task-video-compat.ts`, `stream=1`); downloads stay original. Why: no black previews, no server transcoding.
- Canvas gen nodes pre-assign task UUIDs, kept as `pending` until adopted (`pendingCanvasTask`). Why: lost responses must not orphan tasks.
