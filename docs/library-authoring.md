# Library authoring and score-optional programmes

## Contract and scope

The shared portable workspace already defines `tango.createMusicalWork`, `tango.createMusicalArrangement`, `tango.createMusicalVariant`, `tango.commitVariantRevision` and `tango.assessRosterCoverage`, linked from `tango.feature.scoreEditions`. Programme classification and recovery remain under `tango.feature.browseSetlist` and `tango.feature.editSetlist`. This is a client realization of those draft contracts, not a second normative model. The canonical backend protocol is described in [backend canonical-library.md](https://github.com/niwrA/tango-arranger-backend/blob/main/docs/canonical-library.md). It requires backend PR #13 or later; score-optional programme writes require the flexible programme endpoint introduced in [backend PR #11](https://github.com/niwrA/tango-arranger-backend/pull/11). Deploy the current backend including both protocols before accepting the feature.

### Music catalogue

In Library → My songs → Works & arrangements, load the catalogue. Explicitly create a work (even if it has no arrangement), its arrangement with arranger credits, and one or more variants with exact distinct part IDs. The title is never an identity. A new roster is a new variant; an optional derivation is from an exact already-saved revision of the same work. Definitions are immutable under the existing protocol. The form does not infer a catalogue identity from a local filename, title or musical score.

A local score is selected explicitly: choose the currently open score or a locally saved song, then capture that source. This only reads/clones local data. The declared part IDs can be filled from the selected score; they are not inferred from instrument families. Commit only when the exact distinct part sets match, with a specific variant and the base read from the owner catalogue. The server independently checks authority, the expected revision, the attachment and the command ID; semantic roster verification on the server is still outstanding. Commit creates a new revision without changing local music or prior revisions. The receipt is not a new head observation: refresh the authoritative catalogue after acknowledgement. Opening any exact revision still creates an independent local copy without a write to the cloud.

A missing acknowledgement preserves the same command identity and the exact attachment bytes in the mounted account workspace. Retry is explicit. Confirming discard removes only the local retry, never asserts that the server changed nothing. A definitive stale-revision refusal disables further writes until refresh and explicit target selection. Do not retry with a different expected revision automatically. Switch accounts/log out clears this pending state; recovery across app shutdown is still a separate requirement. No automatic upload, publication or title merging occurs.

### Score-optional setlist authoring

In Library → Setlists, choose a band and open New setlist or Edit. Under Add to programme, the first controls add a piece by title and optional genre, a cortina directly, a break or an announcement. No score, publication or work is required. The published arrangement search remains separate. Every insertion creates its own occurrence, uses the selected insertion point and opens its metadata editor. All changes remain in the draft until explicitly saved. Break duration, notes, music references, independent count-in/upbeat and tempo remain editable in the existing occurrence controls. A reference-only cortina has kind piece, rhythm cortina and no publication ID. An older backend that falls back to the legacy score-only endpoint displays a clear capability notice instead of silently omitting the choices; deploy the current backend and refresh the band.

### Independent acceptance cases

| Input/action | Expected outcome |
|---|---|
| Create a work with an existing title; lose the first acknowledgement; retry | A new identity is created once. The existing work stays unchanged. No attachment upload. |
| Create an arrangement for that work, and a distinct roster variant | Both are explicit new identities. The variant starts at revision zero and has no score. |
| Select a local score, capture and use its roster | The exact declared part set is visible. No upload occurs on capture or definition creation. A different part ID cannot be substituted merely because the number of parts matches. |
| Commit revision one, lose the acknowledgement, then retry after another commit | Same command, expected base, attachment ID and bytes. Receipt is revision one; the latest head read may be revision two. |
| Concurrent head change before commit | Stale rejection; keep local score, no automatic rebase, refresh before another explicit write. |
| Add unscored vals by title and genre, plus cortina | Both are independent scoreless pieces. Cortina is explicitly typed. No publication ID. |
| Add a break and announcement or move an occurrence | No publication fetch or cloud write merely by editing the draft. Existing rich programme save preserves order, metadata and references. |
| Older backend lacks flexible programme support | Explicit capability notice; no silent truncation to legacy scores. |

Tests extend `tests/cloud-client.cjs`, `tests/cloud-account-browser.mjs`, and `tests/cloud-band-browser.mjs`. They use synthetic accounts and mock transport; see CI for execution. Existing backend storage tests remain the authority for atomic revisions, receipts and owner isolation. Local source checks are not hosted UI acceptance.

## Publish an exact canonical revision to a band

The existing portable capability `tango.publishArrangementRevision` (workspace at frontend commit `0cf8af90a316d09df484855b5b315c4dce1611d2`) requires independent source access, destination publisher permission, immutable source revision and idempotent sharing. The client now presents the exact requested revision, including older revisions, as an explicit handoff from Works & arrangements to Bands. Selecting a source does not write or transfer bytes. Choose the destination band, review the title, arrangement, roster variant and revision, then confirm publication. The server independently resolves the source under the authenticated owner, validates the band role, and copies verified bytes and authoritative lineage into the existing separate band library. The source identifiers are scoped to the publishing owner; the existing publishedBy identity is retained without treating it as a musical credit. The source identifiers are provenance, not permission to browse private music. Deploy the companion backend PR first.

The band repertoire shows the arrangement and variant names, original revision number, musical credits and part IDs. Search and programme picking include this identity; duplicate titles remain separate publications. On a lost acknowledgement reuse the same command and exact source revision and destination. The acknowledged publication is selected; adding it to a programme remains a separate explicit draft operation. A newer published revision is a different publication and never changes earlier pins. Existing independent personal-snapshot publications remain available without a canonical lineage claim. Offline archives retain their existing exact publication identities and verified bytes; they do not carry the new private-catalogue provenance labels as a separate field.

Independent acceptance cases:

| Action | Expected outcome |
|---|---|
| Select old revision 1 when the private head is 2 | Handoff to band selection, no byte requests or write; only explicit confirmation creates the historical publication. |
| Select a band where the actor is a reader | Sharing is disabled; backend independently denies it. |
| Reply is lost after save; retry | Identical command, exact variant and revision, same publication ID; a single band publication. |
| The receipt references another variant/revision or destination | Reject acknowledgement; do not identify another publication as the result. |
| Save a programme using publication of revision 1; publish revision 2 | First publication, exact programme pin and downloaded bytes remain unchanged; both labels are distinguishable. |
| Band member reads programme and score | Can read the shared publication only, not the owner's private catalogue or other revisions. |

The browser scenario uses a synthetic service; the companion backend integration suite checks real storage isolation, byte hashes and pins. CI and live two-account/device acceptance are separate.

## Remaining library contract

- Immutable definition corrections, retention/deletion, persisted local-to-canonical association and resumable outbox across app restarts remain open. No old score is migrated or removed by this increment.
- Verify on actual iPhone/iPad installations and with real backend: author from local scores, create a scoreless setlist, save, reopen and prepare offline. Programme timing still does not override the written score's playback engine automatically.
