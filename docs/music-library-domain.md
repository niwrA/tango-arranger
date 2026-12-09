# Music library domain and arrangement variants

Status: agreed direction; proposed contract, not implemented persistence. The Library workspace is the first UI increment. The existing cloud composition IDs refer to uploaded projects, not canonical musical works.

## Musical identity

- **Work (composition/song):** stable ID, title and aliases, composer(s), lyricist(s), genre, optional source/reference metadata. It may have no score. Neither matching titles nor matching files imply identity; a human can associate a work explicitly. Visibility is personal or band-scoped initially, not a global writable catalogue.
- **Musical reference:** a labelled external recording or score reference (URL), with optional orchestra, singer, date and source notes. Multiple references may be linked to a work or to a particular arrangement/variant/programme entry. A recording or interpretation need not have an arrangement; a reference is not ownership of the recording.
- **Arrangement:** stable ID within a work, named musical interpretation/edition, arranger credit (not necessarily an account), owner/scope, optional source references. Multiple arrangers may independently arrange the same work; one arranger may also make multiple distinct interpretations. Credits and edit permissions are separate.
- **Variant:** stable ID within an arrangement, with a name and explicit roster/edition purpose. Full orquesta típica, reduced ensemble, no singer, alternate key or difficulty editions may coexist. A variant may derive from a specific revision of another variant. Each arrangement has at least one variant; the UI may omit the extra level when only one exists.
- **Revision:** immutable committed project snapshot of one variant, with revision number, timestamp, author, optional change summary and parent/base reference. The roster and actual parts are part of the revision snapshot. A revised roster may be saved as a new revision if replacing the old edition is intentional; a separately maintained alternative is a new variant. Do not silently regenerate or mutate other variants.

## Example

Mariposita (work)
- Fresedo-inspired arrangement (arranger A)
  - Full orchestra: 5 violins, 3 bandoneons, piano, bass, voice; r1, r2, r3
  - Reduced ensemble: 2 violins, 1 bandoneon, piano, bass; r1, r2
- Alternative interpretation (arranger A)
  - Instrumental: r1
- Independent arrangement (arranger B)
  - Quartet: r1

All names and rosters here are illustrative, not assertions about historical recordings. An adaptation by another arranger may be its own arrangement with explicit derivation and separate credits. A useful reference can be attached without copying or embedding media.

## Capabilities and invariants

1. Create/import a local song as a new work or associate it explicitly with an existing work; choose a new arrangement, variant or revision intentionally.
2. Search/group by work, arranger, instrumentation, title/alias and availability. Choose compatible variants by exact role/part roster, not just instrument count. Retain the current project roster as the source for actual playback.
3. Save a private draft; commit a new revision using optimistic concurrency. If the expected base is stale, show conflict/reload or create a separate variant; never silently overwrite. Portable local projects keep working without login.
4. Publish an exact immutable variant revision into a band. The band grant/publication is a separate identity from the private source. A later personal edit does not alter a shared publication. Publish updates to the same logical band arrangement when appropriate; historical pins remain valid. Respect existing server-side publisher/member checks.
5. Compose a programme from works, title-only entries, or exact band publication revisions. A work may remain unscored. Choose a specific variant for each scored entry; the same work/arrangement can occur several times with distinct entry IDs. A roster match can suggest an edition, never silently change a published programme. An explicit revision change creates a new setlist revision.
6. In Practice/Perform, open only the selected pinned snapshot plus entry-specific cues (rhythm, BPM, count-in leader/measures, upbeat, references, breaks). Offline bundles retain exact content and metadata. No automatic update during performance. Keep external links as metadata; streaming requires connectivity.
7. Model local/cloud association and lineage explicitly (including account scope). Reopening a known revision should offer reuse or a new independent editable copy. Do not infer cloud ownership from local file metadata; verify current identity and authorization server-side. Sign-out clears online data; explicitly saved offline material remains on the device until removed.
8. Keep musical role/roster separate from access permissions. Grant/revoke band access without changing musical credits or the underlying identity. No cross-band publication merely because titles match.

## Delivery sequence

- Stabilize programme editor and Library navigation/browser tests (#125, #126).
- Agree shared work/arrangement/variant/revision identifiers and scope in the backend; add storage/protocol tests for distinct arrangers, variant independence and optimistic revision updates. With negligible existing users, prefer a clean contract over elaborate migration.
- Add local/cloud association and a Library work-detail view with grouped arrangements and roster variants; explicit import, update, adaptation, publish operations. Add end-to-end tests for same work/different arrangers, same arrangement/different rosters, updating one variant and leaving others untouched.
- Extend band publications and setlist pins to refer to exact variant revisions; implement mixed-programme offline archives and Practice/Perform navigation, including breaks and scoreless pieces. Test disconnected execution, update discovery and old revision retention.
- Add collaborative suggestions, review, provenance and richer discovery after the core flow is stable. Account-scoped durable sessions/outbox and real-device validation are independent acceptance requirements.

The current implementation is still snapshot-copy based. Do not claim variant persistence, canonical composition identity, revision synchronization or mixed-programme offline navigation until implemented and tested.
