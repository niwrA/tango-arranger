# Capability-first interaction in Tango Arranger

**Status:** Design for discussion. No runtime, deployment or project-file changes.
**Baseline:** [main at 34bf8a26](https://github.com/niwrA/tango-arranger/tree/34bf8a26579c5eb48b57f96a95d3716734cda0c0). Source review, not a usability or device test.

## Why

A musician should be able to do the same musical work from a score, a grid, a simpler touch view, or eventually a guided assistant. The work is “make these notes staccato”, not “click this toolbar button”. The result, range, protection rules, and ability to undo should mean the same thing in each view. A new view should compose existing actions, not invent its own musical rules.

This adapts a capability-first design principle: separate the musical operation, the interaction around it, and its presentation. An API by itself is not enough. An action also needs to say what it acts on, what information it needs, what it may change, and whether it is available now. Start as an in-process TypeScript boundary in the existing Vue application, not as a service or a new framework.

## What already exists and what is missing

| Area | Current source | Implication |
| --- | --- | --- |
| Musical edits | [musicalEdit.ts](../src/musicalEdit.ts) has typed selections, action categories, one edit engine and a change result with affected measures and warnings. It prefers `editId` and disambiguates legacy and duplicate keys in a part. | Reuse the engine. A toolbar category and a display-oriented note key are not portable contract IDs. Do not promise that legacy keys remain valid after another revision. |
| Interaction and preview | [App.vue](../src/App.vue) resolves the active score and selection in `applyQuickNote`, stages a draft, and commits it in `commitQuickDraft`. The Inspector also has a direct path via `commitImmediateEdit`. [editPreview.ts](../src/editPreview.ts) projects note changes onto the displayed score; [editAudition.ts](../src/editAudition.ts) computes audition events. | Keep current overlays, audio and ergonomics. Move target resolution, stale checks and the commit decision for the chosen action behind a single reusable controller. Object identity is not a sufficient stale check across saved snapshots or channels. |
| Arrangement Review | [arrangementDiagnostics.ts](../src/arrangementDiagnostics.ts) already provides scoped findings and candidate edits. In App.vue, opening a finding can select the implicated notes and stage a preview; batch refinement follows a separate flow. | Expose inspection before write access. A likely issue or musical judgment must remain a suggestion. No second diagnostic/rule engine and no silent bulk fix. |
| Structural edits and portable songs | [measureClipboard.ts](../src/measureClipboard.ts) models ranges, field masks and paste previews; [io.ts](../src/io.ts) handles portable projects; [localProjects.ts](../src/localProjects.ts) owns the IndexedDB library. The Vue shell handles autosave, active song and history. | Preserve source-of-truth ownership. A prepared edit is not an autosave or an export. Keep the existing song format and report persistence failure separately from an edit in memory. |
| Playback, Practice and Record | The shell coordinates browser permissions, audio unlock, transport, capture and views such as [RecordFocusView](../src/components/recording/RecordFocusView.vue) and [InstrumentLearnView](../src/InstrumentLearnView.vue). | A high-level intent such as opening a loop is reusable. Pointer movement, bow pressure, MIDI traffic, microphone frames and audio scheduling stay in device-side adapters and do not become remote commands. |

## Shape of the boundary

1. **Domain:** existing TypeScript musical logic computes a result from explicit input. No Vue refs, dialogs, DOM, audio, browser storage or network calls in that calculation.
2. **Capability:** stable, versioned user action IDs with typed data and runtime validation at adapter ingress. A descriptor declares intent, targets, inputs and outputs, applicability, side effects, undo support and interaction policy. Availability and blocked reasons are computed from the current trusted session, not guessed from a hidden button. Use schemas or another single maintained definition that can be exported as machine-readable metadata; do not keep an independent human and agent catalog.
3. **Headless interaction:** one controller exposes current scope, prepare, apply and cancel. It returns serializable results and machine-readable codes with enough detail for a view to explain and recover. It enforces revision and authorization checks, not just metadata promises. It uses the existing history/save adapter rather than storing a second score. Audio audition is requested by the view from the exact prepared result, never started by preparing that result.
4. **Presentation:** Score/Grid/Split can keep selecting, engraving and auditioning as now; a guided touch view can show scope, summary and a single Apply button. A text interface can ask for missing details and return the same summary. Compose a small set of approved controls, not a screen-description language. An AI may suggest scope or choose an approved flow; it does not write arbitrary notes to storage, synthesize authorization, or bypass a confirmation.

### First contract: Set articulation on selected notes

Choose **Staccato on explicitly selected Violin II notes** as the first write slice. It is audible, has a visible score result, and already has an implementation. It avoids arrangement generation and new playability rules. Use the existing articulation path in `executeMusicalEdit`; no new staccato algorithm. For the pilot, support one part and the staccato variant only. Keep other editor actions on their current path until they are explicitly migrated.

Illustrative contract, not shipped code:

```yaml
id: notes.set-articulation
version: 1
request:
  projectId: required
  expectedEditRevision: required
  target: { partId: required, noteRefs: nonempty }
  articulation: staccato
prepare:
  writes: false
  returns: [proposalId, baseRevision, affectedMeasures, noteChanges, warnings]
apply:
  input: [proposalId, expectedEditRevision]
  effect: one project edit
  undo: one history entry
  protection: no override in this slice
  repeatApply: never create a second edit or history entry
cancel:
  effect: discard proposal, no project change
errors: [invalid_input, unavailable, stale_revision, unresolved_selection, protected_target, expired_proposal]
```

- **Scope:** adapters may convert displayed bar numbers or selections to canonical coordinates before calling the action. The service uses the untransposed written part and existing project conventions. Note references are opaque, part- and revision-scoped; reject ambiguous, missing or duplicate targets instead of falling back to pitch, nearest note or the currently selected part. Permanent cross-revision note IDs can wait. A stale proposal is invalid even if the UI still shows the same song. Invalidate on any content revision, including undo/redo and in-place score/arrangement changes. Changing the song invalidates the session; changing the UI layout alone does not.
- **Protection and preview:** report protected targets and refuse the entire pilot operation if any are protected; if the existing path behaves differently, characterize that first and keep the distinction explicit rather than silently changing the toolbar. No protection override in new surfaces. Reuse preview and ghost-note highlighting. Existing safe direct edits, where behavior is equivalent, may prepare and immediately commit after a direct user action; text or guided proposals must be shown before Apply. Applying rechecks the proposal, revision and protection and uses exactly the prepared result. No-op produces neither a mutation nor an undo entry.
- **Commit:** update once via the existing history path and let the existing persistence adapter save. Distinguish “applied in editor” from “saved locally”; verify the adapter cannot lose or misattribute a pending edit on failure or song switch. Reject or acknowledge repeat Apply without a second effect. Keep proposed output private to the editor session. Do not introduce persistent proposal tokens, a new undo format or a file migration to prove this concept.
- **Demo:** load a disposable copy of a bundled example, select two notes in the grid, prepare there, and inspect/apply in a simple guided panel. Verify the same articulation on the score, audition it and undo from the editor. A headless adapter must produce the same result from the same fixture. Switching view must not change targets or apply on its own. No cloud account or AI required.

## Delivery sequence

| Step | Work and boundary | Exit test |
| --- | --- | --- |
| TA-CAP-01: Characterize | Trace the specific existing action through Score/Grid, source/playing pitch, preview/direct, undo/redo and persistence. Document observable results and protection rules; add fixtures before refactoring. Note autosave failures separately if found. | Repeatable tests for valid edits, protected and mixed selection, duplicate onset/pitch, transposed display, and an unrelated protected part. Establish baseline on a bundled fixture without touching user data. |
| TA-CAP-02: Extract one action | Define the above descriptor, runtime boundary and in-process controller. Adapt the existing engine and history/save path; migrate only matching Score/Grid entry points. Add no dependencies, file schema or UI redesign. | A pure/headless test runs without Vue/DOM. Preview/direct produce equivalent written changes where both are allowed. A stale, invalid, protected, repeated or no-op request cannot make an extra commit. Exactly one undo/redo restores the correct result. |
| TA-CAP-03: Prove a second presentation | Add an optional guided/touch presentation using the same controller. Show part, measures, affected-note count, warnings and clear Apply/Cancel; keep keyboard focus and screen-reader status. Use existing small components where useful and preserve expert shortcuts. | Start in one surface and finish in the other, retain the exact proposal, see the result and undo. Phone/tablet/desktop browser checks plus a real touch test with musicians, including someone who prefers larger controls. Do not infer usability from viewport tests. |
| TA-CAP-04: Broaden by use case | Make scoped Arrangement Review a read capability first, with certainty, reasons, explicit scope and stable-in-snapshot finding references. Consider a single-finding preview via the same interaction path before batch operations. Later candidates: choose practice loop, export a part, and review then apply a take. | UI and headless findings agree, native workflows keep their behavior, and no new channel can write through a read descriptor. Use feedback from the first two surfaces to choose the next action. |
| TA-CAP-05: Add adapters only if justified | Start with scripted text inputs or a local test adapter. Consider an allowlisted read-only assistant adapter after that. Shared projects, concurrent edit ordering and offline retry depend on a separate backend design and a clear ownership model. | A new channel passes the same contract tests without changes to the musical engine; access is scoped to an explicitly shared project, and egress/confirmation rules are tested before considering any external writes. |

## Local and shared projects

The offline editor and the local library remain the default. Do not require sign-in, a service, AI, or a connection for arrange/practice/perform on local projects. Keep layout preferences, device controls and raw recording local. Keep multiple views in the same editor session for the pilot; no promise of resuming a local draft on another device.

For a future shared project, client-side musical interpretation can still produce previews, but the shared authority must enforce identity, project membership, allowed operations, revision matching, request bounds and idempotent writes. Decide explicitly what server-side data invariants are required before enabling shared writes. Never treat a client preview or an assistant message as authorization. An offline retry should replay the same authorized command ID and payload against its expected revision, not retarget a newer score. A conflict asks for a fresh proposal; it does not silently reapply. Audit actions and outcomes without storing recordings, full scores or lyrics in telemetry.

## Fitness checks and stop rule

- Test alongside `npm run test:musical-edit`, `npm run test:regression`, the production build and focused browser checks. Run portable JSON/ZIP round-trips; for the staccato example also verify standard score export still shows the intended articulation.
- Assert only the selected notes and expected transaction metadata change; preserve pitch, written timing, lyrics, techniques, other parts, editions and protected measures except for the explicitly requested articulation. Test undo/redo, cancel, storage failure, reload and a concurrent change while previewing.
- No new UI copies musical rules. No regression in touch, keyboard access, audition stop behavior or real-time scheduling. Measure the same fixture before and after if a new controller adds noticeable overhead.
- Stop after the vertical slice if the second surface does not reduce duplicated interaction or help musicians complete the task. Reuse only what earned its place.

This design is separate from genre profiles and does not reorder the UX backlog. Defer a generic renderer, universal action registry, cross-device collaboration, remote command execution and AI-generated production UI. New actions can be designed this way without migrating the whole application.

## PR #110 research prototype

The implementation in this draft is **off by default**. Open a PR build (or a local build) with `?capabilityPilot=1`. Open a disposable project with an **unprotected violin measure**; imported or already edited measures may be protected. In Note Editor → Select → Notes, select notes and either use **Articulation → Staccato** in the regular toolbar or open **Guided staccato**. You can start the preview in one surface and apply or cancel it in the other, including after switching between the Notes and Score tabs. The existing audition row offers the original and proposed versions. The existing Undo command reverses the action. Remove the query flag to use the unchanged normal tools.

- [articulationCapability.ts](../src/articulationCapability.ts) describes and prepares just this action. The prototype keeps a single volatile proposal and uses the existing musical edit function and written selection keys. [StaccatoGuide.vue](../src/components/StaccatoGuide.vue) only renders the proposal summary and emits interaction events. The editor owns the revision, applies the result through its existing history and autosave, and invalidates a preview on a song/part change or edit. There is no new saved project schema, network call, or exposed tool.
- For this experiment **a selection containing protected material is blocked as a whole**. The pre-existing manual articulation path outside the opt-in remains unchanged. On apply the existing editor marks the changed material as manual/protected to keep it through regeneration. In a separate subsequent edit of this material, use the normal editor or undo the protection-producing edit; there is no pilot override.
- [Headless tests](../tests/articulation-capability.cjs) cover parity with the existing engine, exact target resolution, stale and cancelled previews, protected measures, no-op/repeat and export. [Chromium tests](../tests/articulation-capability-browser.mjs) exercise the real Vue entry point, preview handoff, cancellation, score rendering, one-step undo/redo, and save/reopen. The experiment inherits the existing persistence implementation; preparing a change never saves. Physical touch/screen-reader usability, musician feedback and alternative-channel evaluation are still open.
