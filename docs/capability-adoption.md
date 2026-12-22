# Capability-oriented development

The portable workspace follows Capability Studio's v1 sharing contract. It extends the original Library/programme slice with account access, band membership, score exchange, arrangement transactions and Practice capture; it is still an incremental functional specification, not complete coverage. See [the reconciliation checkpoint](../.capability-studio/RECONCILIATION.md). The same workspace can be opened in Studio from the repository URL or imported as JSON. No runtime dependency on Studio is introduced. All definitions are draft; examples are synthetic independent expectations.

## Realization and conformance (separate from functional intent)

The existing Vue/TypeScript browser/PWA and C# Azure backend are implementation choices. Current portable project files, IndexedDB, account/session mechanisms and immutable band snapshot transport are implementation evidence, not the functional model. The owner-scoped work/arrangement/variant/revision hierarchy now has a backend implementation and client authoring realization; see [Library authoring and score-optional programmes](library-authoring.md). Canonical historical-revision band publication is implemented in frontend #145 and backend #15; live two-account/device acceptance is separate.

| Capability ID | First realization | Verification scope |
|---|---|---|
| tango.assessRosterCoverage | src/domain/libraryCapabilities.ts / assessRosterCoverage | tests/library-capabilities.cjs executes model scenarios against real pure implementation |
| tango.classifyProgrammeEntry | src/domain/libraryCapabilities.ts / classifyProgrammeEntry | same independent example adapter |
| tango.commitVariantRevision | owner-scoped immutable backend revisions and explicit local-score commit in the catalogue | backend storage scenarios; client protocol and browser scenarios; live acceptance pending |
| tango.publishArrangementRevision | direct authorized historical variant publication and lineage labels | frontend #145 mock-browser and backend #15 storage integration; live acceptance pending |
| tango.prepareProgrammeOffline | mixed-entry v2 archives and manual occurrence navigation | frontend #143 Chromium/archives; durable quota, live/device acceptance and explicit playback overrides outstanding |

The pure functions are reusable implementation contracts; Library roster selection and mixed-programme classification are now present, subject to the conformance limits in the registry. Roster matching compares resolved distinct canonical part IDs, not instrument families, skill or actual musical playability. The entry classifier assumes a valid entry and does not prove access or snapshot integrity. Keep the existing backend's authorization authoritative.

See [progressive conformance](capability-conformance.md) for executable journey checks and the evidence boundary.

## Next functional slices

1. Verify the merged programme editor and Library workspace on the real deployed app; prioritize exact source/pin integrity and physical device checks.
2. Refine work/arrangement/variant creation, explicit revision commit, acquisition and conflict outcomes with independent scenarios; implement stable identities in both repositories.
3. Compose the import → associate work → choose/create arrangement/variant → commit → publish → programme pin journeys using explicit typed bindings and conditional activation rules. Refine write actions with authoritative state, idempotency and expected rejection outcomes before implementation.
4. Compose programme preparation, disconnected execution and resume journeys. Add explicit state/resource integrity outcomes, optional scored entries and independent checks.
5. Extend the same approach incrementally to authentication/access, musical editing, generation, practice feedback and live performance. Expose semantic capabilities to alternative channels and agents only when appropriate; do not make a UI framework or workflow engine normative.

The repository contains five exact-source-pinned browser realization candidates, a shared design standard and a scoped visual workbench draft for each. See [visual realization and design system](design-system.md) for the candidate foundations, component contracts, responsive patterns, exact References import and staged rollout. No standard is claimed adopted or accepted; realization and delivery evidence stay separate. Use the actual Studio validator on the workspace when available; the initial adapter tests check references and selected scenarios only, not full schema conformance or complete business verification.

### Cloud session continuity acceptance

A musician who has signed in to cloud songs or bands should be able to close
and reopen the same app or browser and continue without requesting another
email before the original seven-day session ends. This is a fixed duration,
not a new seven days on each visit. A signed-out, expired or revoked session
requires fresh verification. A login in another app or browser is not implied,
and a tab displaying a superseded account must not act on a different one.
A temporary inability to check the session must not erase local songs or lock
local editing. Independent acceptance cases cover reopen, transient offline
startup, sign-out and expiry, using synthetic accounts only. Transport and
hosting prerequisites are documented separately.

If an emailed code was accepted but the browser's immediate check cannot reach
the service, retry the check on reconnect or from Account, without sending or
redeeming another code. Only the same issued session and original expiry may
be confirmed; a different account must not be opened as a result of the retry.

After a previously confirmed session is revoked, expires, or is replaced in another tab, do not automatically rebind the same view to a different account. If sign-out cannot be confirmed, retain the previous account indicator and offer a retry rather than claiming success. Verify these outcomes with independent mocked browser scenarios; live deployment and installed-device evidence are separate.
