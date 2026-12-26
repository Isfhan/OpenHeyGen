# Data Ownership, Migrations, and Deletion

Checked on 2026-12-25. Companions: [ARCHITECTURE.md](../../ARCHITECTURE.md).

## 1. Storage layout by host

| Record | Pages / Browser (`works`) | Runner v2 (`plan`) | Logical owner |
|---|---|---|---|
| Projects & scenes | IndexedDB `projects` | Postgres `projects` schema | `projects` |
| Avatars (photos/looks) | IndexedDB `avatars` | Postgres `avatars` schema | `avatars` |
| Consent attestations | Embedded in `Avatar.consent` and `Scene.audioConsent` (v1) | Postgres `consent` schema keyed by `person_id` | `consent` |
| Takes (generated clips) | Embedded in `Scene.take` + blobs in `assets` (v1) | Postgres `video` schema keyed by `(scene_id, input_hash)` | `video` |
| Media blobs | IndexedDB `assets` | Local directory or S3-compatible object store | `files` |
| Exported videos | IndexedDB `exports` + blobs in `assets` | Postgres `exports` schema + object store | `exports` |
| Brand kits | IndexedDB `brandKits` | Postgres `brand` schema | `brand` |
| Provider keys | `sessionStorage` by default; `localStorage` only if ticked | Envelope-encrypted; master key outside Postgres | `keys` |
| In-flight paid guards | `localStorage` (`ov.inflight.v1`) + Web Locks | Postgres `jobs` table with expiring leases | `jobs` |

## 2. Origin scoping and project portability

- **One home per project.** There is no implicit background sync between a hosted Pages origin and a local runner. Whichever origin opens the project owns its IndexedDB store and runs its jobs (using the local runner purely as a stage provider when connected remotely).
- **Canonical runner address.** Browser storage for `http://localhost:7717` and `http://127.0.0.1:7717` is completely separate. The runner prints `http://127.0.0.1:7717`; v1.1 redirects `localhost` requests to `127.0.0.1` and warns when `--port` changes so projects and saved keys never appear missing.
- **Validated `.json` project files (`works`).** `apps/web/src/pages/projects/project-file.ts` exports a self-contained JSON bundle (capped at 350 MB) and validates every field on import: rejects unknown versions, hostile MIME types (including `image/svg+xml`), duplicate IDs, and broken references; assigns fresh UUIDs so an imported file can never overwrite an existing confirmed avatar photo; and strips every `attestedAt` consent timestamp so recipients must confirm permission locally.

## 3. Planned v1-to-v2 schema extractions

To preserve strict module independence as concurrent server workers arrive in v2:
1. **`Person`-scoped consent (`consent`):** Extract `Person { id, name }`, link `Avatar` looks, cloned `Voice` records, and uploaded speech assets to `personId`, and store `Consent` once per `(personId, scope)`. Withdrawing consent for a person immediately blocks new jobs, cancels queued jobs, deletes cached `voice-*` and `face-*` assets derived from that person, and flags existing exports.
2. **`voiceRef` indirection (`voices`):** Replace direct `{ providerId, voiceId }` inside `Scene` with a logical `voiceRef` owned by `voices` so swapping a local TTS plugin (for example Kokoro to VoxCPM2) is a single `"Re-link voice"` operation across all projects rather than editing every scene.
3. **Separate `takes` collection (`video`):** Store completed takes outside the `Project` document so background generation finishing Scene 3 never races with live script edits in Scene 1.
4. **Reference-counted media (`files`):** Replace ad-hoc collection scans (`removeUnusedAssets`) with `files.addRef(assetId, ownerRef)`, `files.dropRef(assetId, ownerRef)`, and `madeFrom: { assetIds, personId }`. Only `files` deletes unreferenced blobs after a grace window (never while an active job lease holds a reference), ensuring orphaned `voice-*` and `face-*` cache blobs are also purged when a `person.deleted` event fires.

## 4. Atomic job completion and multi-tenant isolation (`plan` for v2b-1)

- **Job outbox:** When a worker finishes a paid or GPU job, it writes the output blob under a deterministic key derived from `jobId`, then commits one `jobs` transaction marking `succeeded`, recording cost, and inserting an `event-log` outbox row. `video`, `usage`, and `webhooks` consume the outbox idempotently; startup recovery finishes any half-applied outbox rows.
- **`Caller` context and workspace boundaries:** Every L1 and L3 call in v2 takes `Caller { workspaceId, actorId, jobId, traceId }` as its first parameter (fixed local constant in the browser). Every Postgres table enforces row-level security on `workspace_id`, every cache hash and storage path prefixes `workspaceId` so two tenants never share a cached talking-photo clip, each worker runs in a wiped per-job temp directory, and contract tests verify cross-workspace reads always fail.
