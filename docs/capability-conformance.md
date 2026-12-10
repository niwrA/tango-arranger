# Verify useful Tango Arranger journeys against Capability Studio

The [portable workspace](../.capability-studio/workspace.json) describes expected behaviour, not claims about what's released. The separate [conformance inventory](../.capability-studio/conformance.json) records exactly which implementation evidence exists. Its presence does not assert that a run passed.

## First vertical slice: a real programme, not just model replay

1. **Portable inputs and independent expected outcomes.** In Capability Studio, open **Review a published band programme → Simulation → Load saved suite**. Compare the mixed rehearsal with a missing pin, repeated occurrence and empty programme. The portable examples describe the expected plans, without querying the backend.
2. **Real implementation.** `npm run test:capabilities` runs the TypeScript domain functions on the same inputs and compares the results with the stored expectations. The Vue preview uses this planner, not the example results. The test rejects mutations and maps each model capability to an honest coverage level.
3. **Browser and protocol.** `npx playwright install chromium`, then `node --test tests/cloud-band-browser.mjs`. Real Vue and IndexedDB start from a local example, upload it only on explicit request, publish the exact private revision to a band, and save it alongside a reference-only vals, an intermission and an announcement. A distinct member session reopens the programme without edit controls. The portable expectation drives the row and action assertions. If the exact pin is missing, a same-title publication cannot stand in for it. Opening the available pin verifies its bytes before adopting a local copy. Draft-discard and legacy/offline checks stay part of this test.
4. **No overclaims.** The protocol requests are observed against a synthetic service. This does not certify real backend authorization, email delivery, Safari/PWA lifecycle, or mixed-programme offline playback. Model examples and browser assertions are independent evidence. Existing backend identity is a band snapshot, not canonical work/arrangement/variant lineage.

An implementation bug must not be repaired by changing the expectation to match it. To change the contract, review the workspace diff separately. For example, changing the expected unavailable-pin action should first fail conformance until the requirements and UI are intentionally reconciled. Keep platform-specific labels, mock command handling and test evidence out of semantic definitions.

## Offline revision choices

The new **Choose a saved programme revision** scenario models ordering of local choices, not the current cloud revision. A real Chromium regression imports revision 2, then revision 1. Before the fix, the earlier revision moved to the first row. The UI now keeps versions of one band programme together, with the highest saved revision first. An exact reimport preserves its existing saved timestamp and record in a single IndexedDB transaction. Distinct archives with the same revision remain separate and gain a short copy identifier only when needed.

The online setlist panel marks a v1 copy as saved only if the name, ordered publication IDs, song titles and snapshot hashes agree. An equivalent revision number alone is not sufficient. The browser test covers a same-revision copy whose sequence differs; its read-only origin is not mistaken for the cloud pin. No newer copy is chosen automatically and no mixed programme is silently reduced to v1.

**Offline boundary.** The Chromium regression disconnects the already-loaded app, opens a saved archive directly in Perform, and changes entries in both directions. That proves offline access to the saved snapshots, not audible playback using uncached instrument samples. A separate Chromium probe on a production build found that cold navigation fails with the network disconnected: the app has a web manifest but no offline shell. The Library now tells musicians to open Tango Arranger while connected and keep it open. Cold launch and recovery after the OS evicts the app need a separate realization and device test. Even with the app open, first-use audio needs the on-demand audio engine. The production Chromium test opens a saved score without network, then sees an actionable message when playback cannot start. In a separate fresh browser session, playing once while connected allows the transport to start again while offline in the same tab. This does not certify every sample, audible output on a physical device or recovery after a reload.

**Local edits stay local.** Chromium changes a working copy from the published 124 BPM to 101 BPM while offline. A repeated entry and returning from a different song preserve that local edit. Ending the run and reopening the same archive starts again at 124 BPM. New runs currently create copies in My songs as needed. This protects the pin but can leave several copies after repeated rehearsals; resuming an existing run without silently reusing edited music is a separate design problem.

## Rejected and uncertain saves

**Recover a programme draft after a save problem** separates two outcomes. A definitive stale-revision refusal keeps the draft editable and disables saving over the old revision. Refreshing only reads; the draft remains intact. The user can open the current revision (with the existing unsaved-edit warning) or explicitly save the draft to a new setlist. A missing acknowledgment is different: retry uses the original command and payload, including the same new setlist ID. The Chromium fixture verifies both with synthetic responses and a mocked receipt; actual storage atomicity remains backend integration evidence.

## Additional implemented seams

The same model also checks three small pieces of the production application. The browser also exercises the specific Arrange and Practice cases below; the scope remains narrower than full coverage of either work area.

| Area | Independently specified cases | Real implementation |
| --- | --- | --- |
| Arrange | Allow generated notes within the bar; refuse manual notes, protected measures and cross-bar sustains or ties. | The actual preflight exposes a typed refusal. Chromium attempts replacement, sees the refusal and exports the untouched notes. |
| Practice | Separate five detection outcomes from timing and intonation; distinguish a zero score from no target. | The actual scoring function, plus an independent browser comparison of all five displayed counts for a synthetic one-note microphone take. |
| Perform | Keep a full preparatory measure and carry the beat through rests before the pickup; don't apply the song pickup at a later measure. | Written-score playback window plus Chromium traces of the visible count-in and score position when playing from the pickup and a later measure. Not the saved band's instructions, audible output or device latency. |

The Perform stage previously left its highlight on beat 4 for the entire pickup count-in. The stage and instrument view now use the transport for preparatory beats, while the score stays on the chosen measure. Once the written pickup begins, the highlight follows its written beat even if clicks continue through the rest.

Each saved one-step journey expectation is compared again through the corresponding adapter. The Library has the deepest browser coverage; no input from a real musician or band is used.

## Walkthrough pilot: Get ready for band rehearsal

Start with the musician's task, not the catalogue. This is a proposed presentation for the existing [Studio goal discovery](https://github.com/niwrA/capability-studio/tree/feature/progressive-discovery), not a new Studio runtime or a shipped Tango tour. Author the order below explicitly: the review and saved-copy lookup can be calculated independently, but the musician first needs to know which programme and version they are taking to rehearsal.

| Step | First thing the musician needs to see | Expand for detail |
| --- | --- | --- |
| 1. Find tonight's programme | Show the band, programme name and exact revision. Lead with the next playable entry and flag the first missing score. | Reveal the full sequence, cues, breaks and recording links. Use **Review a published band programme → Mixed rehearsal and exact snapshot**. The mixed sample contains a score, a reference-only vals, a break and an announcement. |
| 2. Check any missing score | Say which entry is unavailable. Leave it unavailable even if a different publication has the same song title. Let the musician continue reviewing the others. | Show the reason, exact publication identity and the **Missing pin never uses a replacement** example. Switching to a different score would be a separate explicit choice, not an automatic recovery. |
| 3. Check what will work without a connection | Show which revision is already on this device. A score-only archive can be opened once the app is running. A mixed programme is not offered as a complete offline package yet. | **Choose a saved programme revision** shows why an older import does not displace a newer one. **Prepare a performance programme** is a design with no runnable scenario; link it as such. Explain that reopening a saved archive starts from the original, whereas a working copy may contain local edits. |
| 4. Go to the music | Let the musician start the chosen part in Practice, or open Perform with the prepared score. Keep the existing detailed settings and score controls available. | **Start performance from a written score** demonstrates the pickup and a later starting bar. The score transport tests do not establish that the saved programme's timing instructions drive playback. |

**Try the pilot as a viewer.** Load this draft's workspace into the Studio discovery branch. Filter to **Programme preparation → Musician**, open the mixed review and replay it, then repeat with the missing-pin scenario. The publisher-only journey must not appear in this filtered view. Use the same filter to find the saved-revision example and the model-only Prepare journey; switching to **Perform** should expose the written-score count-in example. The current guide already says its replay is a simulation. Put this distinction on the goal or example card as well, so the first screen can distinguish **design only**, **runnable example**, and **implementation evidence**. The last of those can link to the [conformance inventory](../.capability-studio/conformance.json); don't infer it from a successful simulation or a draft status.

For acceptance in the actual app, follow [the browser programme scenario](../tests/cloud-band-browser.mjs) and [the offline rehearsal scenario](../tests/offline-setlist-browser.mjs). These are separate isolated fixtures. Do not join their results into a claim that a mixed programme can already go from a live band all the way to an offline performance. A future joined run should use the exact same programme and snapshot identities through review, preparation, disconnection and a selected-part start, with separate browser, backend and device evidence.

## Next slices, in dependency order

| Slice | First meaningful test | Minimum proof not yet present |
| --- | --- | --- |
| Local Library identity | Associate a second arrangement to the same work; keep independent variants and sources. | Real persisted canonical identity. Do not equate titles, files or rosters. |
| Revision and publication | Save a revision, reject a concurrent stale base, publish its immutable bytes; a member can access only its band. | Backend integration with isolated storage, retry, and two actors. Browser mocks do not prove access control. |
| Programme preparation and Perform | Preserve the full published sequence, timing cues and exact pins across disconnect; references remain metadata. | A lossless mixed-programme format and actual PWA rehearsal, not v1 score-only export. |
| Arrange | Turn one protected-note edit into preview, explicit confirmation, undo and round-trip. | Project data and export assertions, not just the preflight or a component inventory. |
| Practice | Model one scored articulation against expected sounding duration and a short unsnapped take. | Independent timing fixtures plus instrument/device acceptance. |
| Perform | Resolve count-in and upbeat from the selected occurrence; remain on the same revision through rehearsal. | Shared timing semantics, physical device checks, and recovery after interruption. |

Grow the portable vocabulary only when a journey needs it. Keep compatibility adapters distinct from future contracts and add an independent refusal case with each supported write operation.

## Band repertoire and programme workspace

The existing local-score → private snapshot → band publication → programme flow has a new presentation, not a new identity model. From a saved local song, **Share with band** explicitly prepares a private immutable copy and carries the acknowledged copy ID to the band workspace. Choose the band and confirm publication separately; the initial action must never publish automatically. If acknowledgement is lost, the retry reuses the same command, attachment bytes and sharing intent. A changed account cannot resume the previous account's operation. A local score remains untouched; sharing again is a new independent copy until canonical association is available.

The repertoire lets the publisher choose an existing programme or a new draft before adding a publication. Choosing another draft uses the existing unsaved-change guard. The programme editor separates saved programmes from the running order, provides a searchable picker for direct repeated additions, shows the exact draft target and unsaved state, and permits reordering individual occurrences, not score identities. Breaks and announcements have dedicated entry actions; keyboard/touch up/down controls remain available in addition to pointer drag. All changes remain in the draft until the existing revision-aware save action succeeds. Pressing Enter in the repertoire search inside the editor never submits the draft. Member access stays read-only. These are realization choices using the existing functional contracts; they do not imply canonical revision publication or mixed-programme offline playback.

The browser fixture tests a lost private-copy acknowledgement and same-ID retry, separate publication confirmation, search, repeat additions, announcement creation and occurrence ordering through the real Vue UI. It retains the existing permission, stale revision, missing pin and offline archive checks. CI results and physical-device/visual acceptance remain separate evidence.

## Browse the repertoire of features or follow a role goal

The portable workspace now offers separate entry points. The feature catalogue is grouped by an owning context in Repertoire, Rehearsal and performance, or Arrangement. Features collect existing and prospective reusable functional building blocks by stable capability ID. The journey library is organized by actor role and goal, independent of domain ownership and service permissions. A step explicitly references the feature that supports it; it does not become a feature or a deployment component. The same catalogue feature can appear in more than one journey.

The ten previous one-step journeys remain as task/test scenarios, keeping their identifiers, application links, bindings and expected results. The first goal journey, `tango.prepareConcertPiece`, crosses programme and practice contexts: find the concert setlist, choose the exact occurrence and verify its immutable publication, use the assigned part only when the canonical ID is valid (or choose it explicitly), select section B, listen, try the notes and optionally repeat, play along at a slower tempo, compare compatible earlier results or stop. It never uses a newer score when the pin is missing. Signing in is conditional infrastructure for access, not a goal of this journey.

The fixture proves design behavior, not a deployed end-to-end workflow. Existing source and mock checks cover separately opening exact copies, manually choosing a part and section, reference playback, repeat practice, headphones backing and a local best. The joined setlist-to-Practice handoff, automatic canonical part assignment, slower backing for that route, and date-specific comparisons on the same publication and settings are not established. The comparison examples intentionally refuse another edition and do not invent history. An unavailable backing route does not block silent practice.

Import [the portable workspace](../.capability-studio/workspace.json) into a Capability Studio build that understands optional v1 `features`, journey `kind` and step `featureIds`. Validate there and replay the Concert preparation scenarios. Tango’s `npm run test:capabilities` independently checks existing implementation examples, ownership and feature links, as well as the actual programme-review function against the fixtures. It does not execute new rehearsal contracts.
