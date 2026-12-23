# Tango Arranger visual realization

**Status: design candidate 0.4.0; realization candidates 0.3.1.** The first Library UI implementation increment uses the dark candidate tokens. Adoption and independent visual/musical verification remain separate. Functional outcomes remain in the portable workspace. This is the single design source for the browser/PWA appearances of Library, Programme preparation, Arrange, Practice and Perform.

## What to open in Capability Studio

- [Design standard](../.capability-studio/design-standard.json): 19 verifiable presentation, interaction and development requirements.
- [Reusable visual draft](../.capability-studio/design-draft.json): 64 semantic tokens (light/dark and aliases), 8 materials, 38 component contracts, 28 layout patterns, 184 static previews, all 28 user stories from the pinned model. The same library is used by all five applications.
- [Project References import](../.capability-studio/project-artifacts.json): an immutable source-pinned artifact index with the five realization candidates and the exact standard. Import in the linked project's **Project tools → References**. In the local **Realization → Design System → Standards & scope**, select an exact realization; use one of the drafts below in **Visual workbench → Import draft**. Open the unbound master with no selected target.
- Each target is independently scoped and versioned. The five bound drafts contain identical library bytes, but carry the corresponding realization identity and only its selected user stories. They are exchange snapshots, not independently maintained libraries.

| Application | Realization | Workbench draft |
| --- | --- | --- |
| Library | [library](../.capability-studio/realizations/library.json) | [Library draft](../.capability-studio/design-drafts/library.json) |
| Programme preparation | [programme](../.capability-studio/realizations/programme.json) | [Programme draft](../.capability-studio/design-drafts/programme.json) |
| Arrange | [arrange](../.capability-studio/realizations/arrange.json) | [Arrange draft](../.capability-studio/design-drafts/arrange.json) |
| Practice | [practice](../.capability-studio/realizations/practice.json) | [Practice draft](../.capability-studio/design-drafts/practice.json) |
| Perform | [perform](../.capability-studio/realizations/perform.json) | [Perform draft](../.capability-studio/design-drafts/perform.json) |

The cloud Design System now supports native saved project designs. Version 0.4.0 is the exact readback at lifecycle owner sequence 18 (revision 51606acd96ddfff1c9dbba417895ea96dc8927f24e29c8991c216a6b40a51470); these six portable snapshots mirror those documents. The eleven complete-screen patterns have static illustrative phone, tablet and desktop previews, not executable Tango components. The project References index still pins the unchanged standard and realization candidates; these pins are historical, not adoption. Open the saved master in Realization → Design System → Patterns & layout. Actual score, interaction and device verification must use the application.

## Visual language: a musical desk, not a dashboard

Retain the product's slate background, warm gold accent and calm light alternative. The current dark palette is observed in `src/style.css`; the light theme is a candidate. The existing stylesheet contains hundreds of literal colors, including legitimate specialist musical graphics. Normalize ordinary interface surfaces incrementally; don't blindly replace instrument and notation colors.

| Element | Rule |
| --- | --- |
| Shell | One compact heading/current song or part, main navigation, clear context actions. No duplicated labels or decorative dashboard hero. |
| Typography | Inter/system sans for UI (existing source stack); normal 15 px, secondary 13, section 20, title 24. Use readable notation and real stage typography; no unnecessary uppercase captions. Numeric tempo/beat/measure uses tabular figures if available. |
| Hierarchy | Base, raised, focused, selected and disabled have distinct meanings. Low depth, modest borders, restrained shadows; do not make every item into a card. |
| Accent | Warm gold primary fill; contrasting on-accent text, separate accessible gold text/focus. Blues for playback, not selection. Preserve text and shape indicators for musical roles. |
| Spacing | 4/8/16/20 px semantic spacing; grouped related controls, separation between sections. 8 px regular radius, 6 px compact, 10 px panel. |
| Interactions | 44 px coarse-input target, 36 px compact pointer controls, clear focus outline. Use AppIcon with accessible label; secondary actions quiet, one action primary per decision region. |
| Status | Local device, cloud confirmed, pending, offline-ready (exact revision), unknown, different, missing, draft, reference and break are distinct icon/text states. Do not equate imported/locally saved with cloud publication. |
| Score | Dedicated consistent paper/ink, separately readable selection and playhead, protected/unplayable states distinct. Notation readability outranks shell aesthetics. |
| Stage | High contrast in either theme, large now/next/beat cues, no unnecessary controls or animation. Dedicated stage palette, stable layout. |

Color tokens define intended pairings. Normal text is measured against its actual intended surface, not globally against all palette colors. Use `on-accent` on primary fill; never use amber text on amber fill. Use `accent-text` on neutral surfaces. Rendered contrast, focus, motion, and assistive technology still require real verification.

## Responsive patterns and musical modes

| Context | Phone | Tablet | Desktop |
| --- | --- | --- | --- |
| Library and programme | Search or ordered occurrences, one relevant detail at a time; inspector becomes sheet/full width, preserve back context | Compact list/detail if readable; landscape split | Collection/detail with stable selected record and keyboard navigation |
| Arrange | Score or grid view rather than illegibly narrow split; retain measure selection and optional inspector | Score/grid or split when enough width; scroll inside musical surface | Flexible score/grid/map area, contextual side inspector |
| Practice | Selected part, play/loop/tempo, one score or instrument surface, feedback below | Score with appropriate diagram/tuner; maintain focus | Side-by-side when meaningful, selected part and feedback stay coherent |
| Perform | Current cue, beat, score if available, next cue and transport | Stage-first fullscreen optimized for music stand; landscape adjacent cue where appropriate | Score or focused part, large now/next and pulse; stage controls only |

Phone and tablet decisions should respond to usable CSS viewport, input modality and content rather than physical device names. Test 360, 390, 768, 1024, 1194, 1440 and 2560 CSS px; portrait/landscape, 200% zoom where meaningful, PWA safe areas, iPad touch with keyboard and actual devices. Scroll only the appropriate pane or notation surface; don't trap global navigation or action buttons behind overflow.

### Key workflow priorities
1. **Library:** find a piece, distinguish work/arrangement/variant/exact revision and band publication; use one search/filter surface, compact rows and contextual detail. Display cloud/offline icons with useful text, not multiple badges.
2. **Programme:** add ordinary works without arrangements as well as scored, scoreless/reference, break, cortina and announcement occurrences. One ordered list, edit cues in a detail view, keep rhythm, BPM, count-in leader/measures and pickup precise. Reorder safely by drag or buttons.
3. **Arrange:** prioritize actual score and grid; maintain part/measure selection, safety/protection and explicit before/after undo. Integrity review default Important, grouped evidence and uncertainty, clear target and original/proposed notes, listen/preview separate from apply. All findings and export remain accessible.
4. **Practice:** part selection, loop, tempo, tuner, actual instrument guidance, capture/feedback. Keep evidence of note detection separate from inferred skill. Do not silently replace a score after capture.
5. **Perform:** stable NOW/NEXT, role, count-in/pulse, score-first. A scoreless item or cortina is a genuine performance state, not an error. Offline readiness is independent of cloud session. Playback never begins from navigation alone.

## Developer handoff and rollout

1. Shared token layer and primitive components: ordinary surfaces, typography, spacing, button variants, status/icons, focus, action menu, dialogs, forms, collection/detail shell. Keep existing functionality and introduce tokens incrementally.
2. Library and setlist/Programme UX: consolidate search/filter, edition actions, cue editor, status and offline preparation; support long titles, missing and pending states.
3. Arrange: map/score/editor command grouping, inspector, import and grouped review. Protect exact written/sounding semantics.
4. Practice/Perform: large score/surface, reliable transport and stage controls; special renderers, not generic UI card surrogates.
5. Acceptance and design adoption: screenshot review across devices and themes, contrast/focus/keyboard/touch, performance and independent score/music state review, recorded separately from deployment and functional conformance.

Source anchors: `src/App.vue` (shell, editor, playback, review, practice and stage), `src/style.css` (current UI visual rules), `src/AppIcon.vue` (existing icon language), `src/LibraryStatus.vue` (actual state labels), `src/MusicCataloguePanel.vue` (work/revision), `src/CloudBandPanel.vue` (programme/offline), `src/CloudAccountPanel.vue` (account), `src/ArrangementScore.vue` (OSMD score). Scope pinned to the current functional model after PR #146; all 28 user stories and five application scopes are unchanged from the earlier design candidate. Actual layout remains independently reviewable.

### Verification status

The six candidate snapshot files are not proof of an implemented redesign. The exact current Capability Studio design-library parser was exercised for the master plus the five scoped drafts; the current realization resolver was exercised with all five targets. The authoritative JSON Schema was validated using Python jsonschema (Ajv unavailable in the local environment); semantic links and intended token contrast pairs were checked independently. Actual browser screenshot and physical iPad/phone acceptance remain outstanding. The portable check `node tests/design-realization.cjs` validates artifact consistency and intended contrast without requiring a Studio installation; do not mistake it for complete Studio or WCAG conformance.

### First implementation increment — Library

The shared dark token layer in `src/design-tokens.css` is extracted from v0.4.0. `src/library-design.css` applies it to Library chrome, local collections, canonical work/edition browsing, band and programme surfaces; `LibraryStatus.vue` maps existing state semantics to the same status colors. The global musical editor, stage and actual score styles are intentionally unchanged. Light values are retained in the design for later runtime adoption.

- `App.vue`: one Music library page title, no decorative hero; phone local-song collection/details with explicit back and focus restoration; wide views keep existing collection/detail selection.
- `MusicCataloguePanel.vue`: compact searchable work rows, selected work details alongside on wider viewports and a separate narrow detail with back; exact revision selection, editor locks, pending retry and publication confirmation remain unchanged. Search/filter remains separate for local scores and canonical cloud works because the two sources have different identity and freshness boundaries. Full cross-source browsing is future work.
- `CloudBandPanel.vue` and programme editor: shared presentation only. Existing ordering, mixed cues, drafts, saved revisions and offline preparation paths remain unchanged; full phone cue editor redesign and improvements to other workspaces follow.

Verification: `node tests/design-realization.cjs` checks the portable snapshots, token-to-CSS mapping, intended contrast and viewport selector coverage. Existing mock-cloud browser tests include local and canonical phone selection/back, wide detail, preserved search/selection, and no new cloud calls from selection. Full production build, integration tests and actual browser review must pass the normal PR gate; physical-device acceptance and adoption remain separate.
