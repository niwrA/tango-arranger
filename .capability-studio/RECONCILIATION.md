# Tango Arranger — reconciliation checkpoint (21 December 2026)

This is a proposed reconciliation of the portable model, realization candidates and project Work board, based on the exact [frontend main](https://github.com/niwrA/tango-arranger/tree/868861f0db41b7d12732e616c44680a9872e125e) and [backend main](https://github.com/niwrA/tango-arranger-backend/tree/a64d62aefb1af144b3fc31dafaa5ccd769356c25) revisions read on 21 December 2026. Cloud model, cloud Work, GitHub model and review candidate are distinct authorities. No application behavior, Azure configuration, grants or deployment was changed.

## Specification

- Keep every existing definition ID and every independent example. Reconcile both main changes after the earlier design branch diverged: preserve explicitly selected historical publication revision upon refresh, and replace obsolete “mixed preparation not implemented” with actual remaining acceptance concerns.
- New draft scope: account verification/restore/logout; independent band identity and membership (including role vs musical part), authorized repertoire read; rich programme save; private copies; musical import/export, reversible edits; captured Practice take context and instrument-specific input interpretation. Terms/scenarios are synthetic, local implementation observations are pinned, and trusted authority/context verdicts are not caller-provided permission. Decompose authoritative acquisition and actions in later slices.
- 18 features, 40 capabilities, 28 portable user stories (the Studio UI now calls the existing composition records User Stories), 81 terms, 5 applications, 3 candidate profiles and 5 still-proposed coverage increments. Do not equate draft status with implemented delivery. Preserve the still-proposed status of broader coverage and design adoption.
- [Conformance registry](conformance.json) records implementation/partial evidence separately. Mock browser, pure domain checks and isolated storage tests do not imply hosted Azure, physical device, actual email, external notation software, or musician acceptance.

## Source-pinned delivery observations

Checked the following PRs for merged state and successful head CI runs. A GitHub merge or a successful CI run is not a recorded formal release; no live deployed commit or data-plane acceptance is claimed. The exact head and merged commits are listed for reproducibility.

| PR | Tested head | Merge commit | Successful CI |
| --- | --- | --- | --- |
| [tango-arranger #134](https://github.com/niwrA/tango-arranger/pull/134) | `1f5940cb0707c9efcf2a3682619f1ee5cb9d3236` | `157d87a60e8d770c7ef52ea12f943c94621d3347` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50500504894); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50499908833) |
| [tango-arranger #138](https://github.com/niwrA/tango-arranger/pull/138) | `fad94de2684b50d73c485381ef40d13f05946e83` | `5ce56fb475160e8af481dfb2a9a5bd3790362d40` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/49702610988); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/49701581216) |
| [tango-arranger #140](https://github.com/niwrA/tango-arranger/pull/140) | `2776901269ecc4eb26846af0fa4ff28c21953416` | `478fd2271dee8bb85cbfa4b0400411ba0180dcfe` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/49770750662); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/49767832444) |
| [tango-arranger #141](https://github.com/niwrA/tango-arranger/pull/141) | `4783d61381ef9322f981132d4ec42c25760dbf49` | `07a8d12cdc5961adc85ed80666be203689e66332` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50011387736); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50006074943) |
| [tango-arranger #142](https://github.com/niwrA/tango-arranger/pull/142) | `f31d77da455edcf49b59ab34a1475c3fc9182aa1` | `90a706055b5aab71a8c2e65719a50714d6af0029` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50022899180); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50021661258) |
| [tango-arranger #143](https://github.com/niwrA/tango-arranger/pull/143) | `ded918b6a9fb3e6806326986b258af08075a1b17` | `47d7828837a52fbe21e3f1c6b8bf647dac767be4` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50032723474); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50030838491) |
| [tango-arranger #144](https://github.com/niwrA/tango-arranger/pull/144) | `ca4a2434b4f91c6edacc7357b7490f7a14ff2cec` | `0cf8af90a316d09df484855b5b315c4dce1611d2` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50535776987); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50535023016) |
| [tango-arranger #145](https://github.com/niwrA/tango-arranger/pull/145) | `40c39dac761137726e425c5c6cdcd398ec434721` | `868861f0db41b7d12732e616c44680a9872e125e` | [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50834608755); [Azure Static Web Apps CI/CD](https://github.com/niwrA/tango-arranger/actions/runs/50771192820) |
| [tango-arranger-backend #11](https://github.com/niwrA/tango-arranger-backend/pull/11) | `90542885f932025eb8ec5649429b50fba68a6bc4` | `943253d2f1f28c597612b25ae404d4d4e1c301e4` | [Build and test](https://github.com/niwrA/tango-arranger-backend/actions/runs/48369234433) |
| [tango-arranger-backend #13](https://github.com/niwrA/tango-arranger-backend/pull/13) | `17c05dedda08f825e5757c1c42181092dad82eb6` | `a463cadb81cc1f08b52ec278fdc8ffde09ebdb29` | [Build and test](https://github.com/niwrA/tango-arranger-backend/actions/runs/48499541694) |
| [tango-arranger-backend #14](https://github.com/niwrA/tango-arranger-backend/pull/14) | `a26f7bd23d461ca4db984d6e5fb066745243012b` | `597eca057fbf496b90c0c58ddfb6e4a302509ab4` | [Infrastructure validation](https://github.com/niwrA/tango-arranger-backend/actions/runs/50499917152); [Build and test](https://github.com/niwrA/tango-arranger-backend/actions/runs/50499917148) |
| [tango-arranger-backend #15](https://github.com/niwrA/tango-arranger-backend/pull/15) | `9b71d88acbb0f36b6dbc4cd4b667b77c4754179a` | `0292927c15c527d91ac032068da21824d762c866` | [Build and test](https://github.com/niwrA/tango-arranger-backend/actions/runs/50609958149) |
| [tango-arranger-backend #16](https://github.com/niwrA/tango-arranger-backend/pull/16) | `63c17232f619189c8fe9638dfd316c3bed5e35c5` | `a64d62aefb1af144b3fc31dafaa5ccd769356c25` | [Build and test](https://github.com/niwrA/tango-arranger-backend/actions/runs/50823975555) |

Related historical changes: backend #1–10 and frontend #117, #119–126, #128–133, #136–137. Older work descriptions in the Markdown boards are not authoritative for current status; #111 is an older still-open optional-backend PR, check supersession by #117 rather than restarting that code. #135 Bandoneon sound is still open; #139 is this design/Work review. Six open frontend issues are represented in the corresponding Work cards: #14 expressive gestures, #17 score editor/notation, #18 Bandoneon layout, #32 activity navigation, #35 orchestration and #43 piano practice.

## Portable Work plan

The [Work board](work.json) uses the current supported schema version 4, with all seven original task IDs retained. It contains 41 tasks: 33 actionable follow-ups and 8 already implemented packages awaiting remaining acceptance. No task is marked Done or Released merely because a PR merged. Links point into the reconciled model; priorities and acyclic prerequisites are proposed. No assignment/readiness is implied by the portable candidate.

The historical [frontend board](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD) (97 identified TA-* task identifiers including TA-LIBRARY) and [backend board](https://github.com/niwrA/tango-arranger-backend/blob/a64d62aefb1af144b3fc31dafaa5ccd769356c25/PROJECT-BOARD.MD) (TAB-001–017) remain available verbatim. This is a grouping and triage plan, not a bulk claim that all historical tasks are open or that all are closed. Older checkboxes that relate to unavailable dependency installation or code that has since passed CI require evidence reconciliation, not automatic new development work.

### Frontend task-ID crosswalk
| Reconciled Work card (prefix `tango.work.`) | Historical identifiers to review |
| --- | --- |
| activity-navigation | TA-HEADER-REFLOW-26, TA-QUIET-STATUS-26, TA-RESTORE-VIEW-26, TA-TOOLBAR-SPEED-26, TA-UI-23, TA-WIDE-25 |
| audio-realism | TA-AUDIO-26, TA-AUDIO-LIB-26, TA-PIANO-SAMPLE-26, TA-VIOLIN-ATTACK-26, TA-VIOLIN-SAMPLES-26 |
| bandoneon-layout | TA-BAND-LAYOUT-26 |
| catalogue-lifecycle | TA-LIBRARY |
| durable-outbox | TA-CLOUD-03 |
| expressive-gestures | TA-DYNAMICS-LOOP-26, TA-DYNAMICS-UX-26, TA-EDIT-DYNAMICS, TA-EDIT-TECHNIQUE, TA-EXPR-25, TA-GESTURE-ENTRY-26, TA-MULTITOUCH-26, TA-STRING-ENTRY-26, TA-SUSTAIN-RECORD-26, TA-VIBRATO-RESEARCH-26 |
| guitar-realism | TA-GUITAR-01, TA-GUITAR-02, TA-GUITAR-03, TA-GUITAR-04, TA-GUITAR-05, TA-GUITAR-06, TA-GUITAR-07, TA-GUITAR-08, TA-GUITAR-09, TA-GUITAR-10, TA-GUITAR-11, TA-GUITAR-12, TA-GUITAR-13, TA-GUITAR-14, TA-GUITAR-15, TA-GUITAR-16, TA-GUITAR-17, TA-GUITAR-18, TA-GUITAR-19, TA-GUITAR-20, TA-GUITAR-21 |
| offline-provenance | TA-CLOUD-05 |
| orchestration | TA-ARP-24, TA-ART-19, TA-CHORD-21, TA-EDIT-BRUSH, TA-EDIT-HARMONY, TA-FIG-25, TA-PIANO-BASS-26, TA-VIOLIN-22 |
| piano-guidance | TA-COMPACT-PIANO-26, TA-PIANO-21, TA-PIANO-88-26, TA-STAGE-PIANO-26 |
| practice-feedback | TA-EDIT-TUTOR |
| recording-studio | TA-PLAY-01, TA-PLAY-02, TA-PLAY-03, TA-PLAY-04, TA-PLAY-05, TA-PLAY-06, TA-PLAY-07, TA-PLAY-08, TA-PLAY-09, TA-PLAY-10, TA-PLAY-11, TA-PLAY-12, TA-PLAY-13, TA-PLAY-14, TA-PLAY-15, TA-PLAY-16, TA-PLAY-17, TA-PLAY-18, TA-PLAY-19, TA-PLAY-20, TA-PLAY-21, TA-PLAY-22 |
| score-editor | TA-EDIT-CORE, TA-EDIT-OPTIMIZE, TA-EDIT-PREVIEW, TA-EDIT-SCORE, TA-EDIT-VALIDATE, TA-NOTATION-26 |
| stage-ux | TA-BASS-ORIENTATION-26, TA-FOCUS-SPEED-26, TA-LOOP-20, TA-PERFORMANCE-QA-26, TA-STAGE-DYNAMICS-26, TA-STAGE-LYRICS-26, TA-STAGE-ROLE-26 |
| verify-infrastructure | TA-CLOUD-01 |
| verify-live-auth | TA-CLOUD-02 |
| verify-live-band | TA-CLOUD-04 |

### Backend task-ID crosswalk
| Historical task | Reconciled follow-up card(s) (prefix `tango.work.`) |
| --- | --- |
| TAB-001 | verify-infrastructure |
| TAB-002 | verify-infrastructure, realtime |
| TAB-003 | catalogue-lifecycle |
| TAB-004 | verify-live-auth, security-lifecycle |
| TAB-005 | verify-infrastructure |
| TAB-006 | verify-infrastructure |
| TAB-007 | security-lifecycle |
| TAB-008 | verify-infrastructure, security-lifecycle |
| TAB-009 | durable-outbox |
| TAB-010 | shared-editing |
| TAB-011 | durable-outbox |
| TAB-012 | catalogue-lifecycle, shared-editing |
| TAB-013 | shared-editing |
| TAB-014 | realtime |
| TAB-015 | band-lifecycle |
| TAB-016 | offline-provenance, programme-timing |
| TAB-017 | shared-editing |

### Historical unchecked checklist crosswalk

The 35 unchecked checklist lines are retained at their exact source and assigned to follow-up review areas. These are not automatically new independent tasks. A past local build failure is not proof of a failure on the current main.

| Source line | Review area | Historical text |
| --- | --- | --- |
| [L74](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L74) | audio-realism | - [ ] Verify score/grid parity and split navigation, preview audition lifecycle, empty staff and accidental mapping, chords, rests, touch/pointer cancellation, and selection versus playback/Tutor/preview feedback. Add browser tests where practical; test physical iPad Safari portrait/landscape and Apple Pencil separately. |
| [L75](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L75) | score-exchange-qa | - [ ] Check MusicXML/MuseScore and portable project round-trip for changed notes, expression, fingering, ties and protected editions. Do not claim device or musical acceptance from source assertions alone. |
| [L175](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L175) | score-exchange-qa | - [ ] Correct written/concert pitch and supported notation checked in MusicXML, browser engraving and portable project tests, including alternate MusicXML TAB. Native MSCZ structure tested; verification in actual MuseScore remains required. |
| [L177](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L177) | device-acceptance | - [ ] Physical iPad/Safari, Apple Pencil and musician acceptance remain open. See [Guitar support](docs/guitar-support.md) for supported paths and limits. |
| [L346](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L346) | score-exchange-qa | - [ ] Validate full 94/92-bar imported PlayScore arrangements visually in Safari and MuseScore. |
| [L347](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L347) | score-exchange-qa | - [ ] Expand musical alignment to detect repeated phrases, unnotated returns and more ambiguous violin passages. |
| [L395](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L395) | device-acceptance | - [ ] Physical iPad Safari and desktop-browser accessibility/touch acceptance testing. |
| [L405](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L405) | device-acceptance | - [ ] Verify iPad Safari and desktop pointer/keyboard behavior manually, including scrolling cancellation and popup focus. |
| [L406](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L406) | orchestration | - [ ] Expand per-instrument rhythm ergonomics, harmonic retiming checks and phrase-based automatic rhythm recommendations later. |
| [L419](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L419) | score-exchange-qa | - [ ] Validate touch interaction in Safari on iPad and inspect exported phrase arrangements in MuseScore. |
| [L420](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L420) | orchestration | - [ ] Reduce duplicated phrase-plan source data in edition signatures for very large ensembles and fine-grained phrase plans; current signatures retain the complete source for staleness comparison. |
| [L421](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L421) | orchestration | - [ ] Improve phrase discovery from melodic contour and harmony, cross-part voice leading, advanced violin fingering/double stops, bandoneon/contrabass ergonomic modeling, and historical-corpus comparison. |
| [L436](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L436) | score-exchange-qa | - [ ] Actual MuseScore printing and iPad Safari acceptance testing. |
| [L437](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L437) | orchestration | - [ ] More sophisticated instrument-specific difficulty metrics and phrase |
| [L455](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L455) | validate-cast / device-acceptance | - [ ] Verify real browser drag behavior and complete Vue build. |
| [L463](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L463) | validate-cast / device-acceptance | - [ ] Verify production Vue build and manual keyboard/touch browser interactions on deployed app. |
| [L483](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L483) | validate-cast / device-acceptance | - [ ] Verify Vue production build and touch interaction on deployed device. |
| [L491](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L491) | audio-realism | - [ ] Full Vue build and real-browser audio test (npm dependencies unavailable locally). |
| [L499](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L499) | validate-cast / device-acceptance | - [ ] Verify keyboard interaction and full Vue production build in deployed browser. |
| [L544](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L544) | audio-realism | - [ ] Verify actual audio playback and browser console behavior on deployed Azure Static Web Apps, Chrome, Firefox and Safari. |
| [L550](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L550) | validate-cast / device-acceptance | - [ ] Verify complete `npm run build` in CI after dependencies install. |
| [L558](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L558) | score-exchange-qa | - [ ] Validate exported score visually in MuseScore 4 on a local installation. |
| [L624](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L624) | validate-cast / device-acceptance | - [ ] Production Vue typecheck/build. Registry resolution (`EAI_AGAIN`) prevented dependency installation. |
| [L625](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L625) | score-exchange-qa | - [ ] Actual MuseScore 4 import to confirm no warnings. |
| [L626](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L626) | audio-realism | - [ ] Historical corpus and human-ear comparison. |
| [L627](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L627) | audio-realism | - [ ] Full playback and portable `.tango` browser test. |
| [L656](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L656) | validate-cast / device-acceptance | - [ ] Full Vite Vue production build with dependencies installed. |
| [L657](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L657) | score-exchange-qa | - [ ] MuseScore 4 application import, actual articulation engraving, and playback listening. |
| [L658](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L658) | score-exchange-qa | - [ ] End-to-end browser interaction/round-trip test. |
| [L678](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L678) | validate-cast / device-acceptance | - [ ] Full Vue production build (`npm run build`) not available in this environment without installed npm dependencies. |
| [L679](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L679) | device-acceptance | - [ ] Browser UX (including matrix scrolling, selection and bulk edits) needs interactive verification. |
| [L680](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L680) | score-exchange-qa | - [ ] MuseScore 4 application import remains outstanding. |
| [L704](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L704) | validate-cast / device-acceptance | - [ ] Full Vue production build with npm dependencies. |
| [L705](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L705) | score-exchange-qa | - [ ] Browser UX, import/save and actual MuseScore 4 import. |
| [L865](https://github.com/niwrA/tango-arranger/blob/868861f0db41b7d12732e616c44680a9872e125e/PROJECT-BOARD.MD#L865) | validate-cast / device-acceptance | - [ ] Verify touch resizing on physical mobile browsers and complete Vue/Vite production build. |

## Live cloud reconciliation

At read time, DEV workspace `niwra.tango-arranger` still pinned functional source `478fd2271dee8bb85cbfa4b0400411ba0180dcfe`, functional revision `9e05eec2bafdcd9b29ed6a13b313e5ce2501758b99519cecaf0e4ad134ab4b09`, sequence 0. The connector rejected the attempted exact existing capability field update with an unknown-tool/invalid-arguments response. No functional model edit is claimed. The current connector also cannot expose whole-model replacement, import task-feature links or historical status/evidence.

The authorized Work service did commit all 33 outstanding task cards additively under their portable IDs, then their priorities and exact in-cloud prerequisites. Verified by re-read: board sequence 71, revision `27d28171fca249a0b2190a36c3eee1fa`, 35 cards including the two pre-existing CaSt/SignalR test cards, 33 product/reconciliation tasks in To do, no new readiness or claims. Creation is currently restricted to Dot; they are assigned to Dot, not declared ready or in progress. Existing test cards untouched. Eight portable Verification cards remain evidence records in Git; missing historical verification prerequisites are stated in affected cloud descriptions and must be checked before readiness. Their state, feature links, realization and delivery observations were not fabricated or imported.

## Candidate realization pins

All five browser realization candidates are version `0.2.1` and pin exact functional source commit `fd0a0e2cd0970902b8511c54b0e07ca5f9559adb`. This replaces the earlier `0.2.0` candidate pin: the workspace now expresses the five proposal dates in Studio’s required canonical UTC timestamp format, without changing proposal intent or functional definitions. The design standard retains its original `0.1.0` identity. A pin identifies source, not approved scope, adoption, conformance or release. Review preservation of this exact source after squash merging.

## Required review and handoff

1. Review the current design candidate and exact model in current CaSt; run the full Studio semantic validator, visual parser, realization resolver and board import tests. Source checks and JSON Schema validation are not that full workflow.
2. Review/merge the reconciled design PR. A merged repository alone does not publish to the cloud. Review the project update in Project tools / Cloud backing and explicitly publish the exact agreed functional snapshot; preserve cloud edits and review any conflict. Do not replace the live board with a portable export that would drop the two test cards or independent updates.
3. Reconcile the eight verification records, feature links and external prerequisites in the authorized GUI or future service commands. Do not treat imported PR observations as authored completion, actual deployment or accepted scope.
4. Continue by verifying deployed session continuity, then real two-account canonical publication and programme pins; prioritize score-first practice feedback, bandoneon/piano guidance and offline reliability. More detailed arranging, instrument and collaboration contracts remain open.

### Local validation of this increment

Current Studio's JSON Schemas for the portable model, board and manifest were executed with a Draft 7 validator; all passed. New scenario inputs/outcomes were validated against the declared term schemas (28 cases); all previous IDs, port/story bindings, feature/ownership links, board links and acyclic dependencies resolved. All 40 capabilities have an explicit conformance level and the referenced frontend test paths exist. The candidate standard and all five repinned realization JSON artifacts also passed the actual Studio realization-artifact JSON Schema and local application/requirement/applicability reference checks. The expanded application test file passed node syntax validation. The full Studio CLI, semantic resolver, browser validation, real-device and live acceptance were not run in this workspace; GitHub application CI is separate.
