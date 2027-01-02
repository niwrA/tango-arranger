# TA-GENRE — Extensible genre and style profiles

Status: proposed design, not implemented. Priority: upcoming feature epic, below the active shared-editor roadmap and urgent regressions/data-loss fixes. No release commitment. Initial expansion targets: jazz, classical and bluegrass; tango remains the reference implementation and supported default.

## Intent

Evolve the local-first composition, arrangement, notation and practice workbench into a genre-independent platform without sacrificing tango-specific expertise. Users should be able to create, duplicate, edit, select, import and export profiles without code changes whenever the required musical capabilities already exist. A genre is not an instrument roster, meter, playback preset or guarantee of musical authenticity.

Non-goals for the first delivery: wholesale engine rewrite, executable user plugins, automatic genre classification, automatic reharmonization of existing songs, exhaustive historical style emulation, mandatory rebranding, or simultaneous implementation of all new instruments and meters.

## Existing foundations and coupling

| Source | Reuse / required change |
|---|---|
| [orchestraStyle.ts](../src/orchestraStyle.ts) | Existing declarative pulses, accent/gate/velocity/register and phrase expression tables; replace closed OrchestraStyleId lookup with validated runtime registry while retaining legacy identifiers. Review 4/4-only override resolution and normalized eight-unit pulse assumptions. |
| [music.ts](../src/music.ts) | Shared roles, notes, instrument capabilities, chord and generation logic. Extract factory roster, tango articulation defaults, role/technique defaults and style-dependent generation choices; retain instrument constraints. Audit all generation branches and fallbacks before migration. |
| [phrasePlan.ts](../src/phrasePlan.ts) | Retain explicit phrase plans; move default eight-bar grouping, tango violin and traditional bass defaults into profile policy. |
| [guitarArrangement.ts](../src/guitarArrangement.ts) | Preserve voicing/playability and lane assignment; replace style switch and automatic three-beat vals selection with contextual pattern policy. Existing nylon-string implementation is not a steel-string/banjo model. |
| [customRhythms.ts](../src/customRhythms.ts) | Reuse validation/editor where possible; currently device-local, restricted to 2/4, 3/4, 4/4. Make profile patterns portable without changing the existing user library contract. |
| [rosterPresets.ts](../src/rosterPresets.ts) | Independent editable ensemble presets; recommend rather than enforce rosters. |
| [musicalEdit.ts](../src/musicalEdit.ts) | Shared commands, preview, audition, protection and history; local generation and brushes must use the same profile resolver as full generation. |
| [localProjects.ts](../src/localProjects.ts) | Persist project profile selection/snapshot; audit portable backups and import validation as well as IndexedDB. |

The current instrument family union and part-name validation are closed. Existing families include piano, contrabass, violin, bandoneon, voice, guitar, clarinet, flute, trumpet and trombone. New families need end-to-end capability work, not just names in a profile. Current score import documents one meter and BPM per project; compound/odd meters and variable meter require a separate representation audit.

## Architecture and ownership

- Shared musical domain: pitch, harmony, rhythm/time representation, notes, score editing, transformations and export semantics.
- Instrument capabilities: range, transposition, notation, physical playability, voicing/fingering, articulation support and audio rendering; independent of genre.
- Profile data: musical defaults, pattern libraries, weighted preferences, role/texture policy, articulation and performance defaults, style variants and recommended ensembles.
- Registered strategies: complex algorithms such as walking bass, contrapuntal accompaniment, crosspicking or swing interpretation. Profiles refer to stable capability IDs and validated parameters; no arbitrary code/eval in imported JSON.
- Resolver: pure, deterministic, shared by generation, brush/rhythm editing and previews. Resolve once per generation transaction; pass context explicitly rather than adding mutable global active genre state.

Keep existing style APIs as a compatibility adapter initially. Prefer composition of reusable pattern/strategy modules over deep class hierarchies. Keep user-supplied profile definitions declarative; add strategy implementations only for genuinely new musical capabilities.

### Proposed contracts (illustrative, not final API)

```ts
interface GenreProfile {
  schemaVersion: 1;
  id: string;                  // immutable namespaced identity
  revision: number;            // immutable published revision
  name: string;
  description?: string;
  defaults: {
    meter: { numerator: number; denominator: number };
    bpm: number;
    phraseBars: number;
    recommendedRosterIds: string[];
  };
  patterns: RhythmPatternDefinition[];
  policy: ArrangementPolicy;
  styles: StyleVariant[];
}
interface StyleVariant {
  id: string;
  name: string;
  overrides: PartialPolicy;
}
interface ProjectProfileSelection {
  genreId: string;
  revision: number;
  styleId: string;
  snapshot: GenreProfile;       // validated portable resolved data
}
```

Names above are placeholders; define strict domain types before implementation. ArrangementPolicy should contain typed rhythm, harmony/voicing, bass, role/texture, articulation, expression and instrument-specific preference sections. Each strategy reference includes a stable ID, version where needed and schema-validated parameters. Distinguish hard constraints (playability, explicit rests, protected material) from soft preferences. Use explicit merge rules per field: maps by key, lists replaced unless an explicit composition operation is defined; no generic recursive merge of arbitrary JSON. Start with one genre plus style variants, independent ensemble presets and project overrides; defer arbitrary multiple inheritance.

Rhythm definitions must carry meter compatibility and explicit timing units; distinguish written durations from performance timing/gate, accents and velocity. Do not silently stretch patterns between unrelated meters. A future rational beat/grid model should support compound meter and tuplets without conflating numerator with quarter-note duration. Existing normalized tango pulse conversion remains a legacy strategy until equivalent output is established.

### Resolution and persistence

Precedence for generation defaults: neutral shared defaults → selected genre → selected style → explicit section style → explicit phrase style → explicit project/measure/part settings, subject to existing phrase/measure override semantics (audit before changing them). Explicit authored notes, rests, locks and instrument limits always win over generated preferences. Style strength interpolates only documented numeric preferences or selects explicitly defined fallback policy; zero must not silently mean traditional tango outside tango.

Snapshot the selected profile and all referenced declarative patterns in project backups; store strategy IDs/versions and report unavailable capabilities. Library edits create new revisions; existing songs do not silently adopt revisions. Offer explicit update with diff/preview. Stable IDs are distinct from display names. Built-ins are immutable, duplicable; custom profiles may be renamed/deleted without breaking saved songs. Unknown schema versions, unresolved strategies, invalid pattern bounds, nonfinite parameters, duplicate IDs and unsupported meters must produce actionable validation errors. Missing capabilities degrade only through documented user-approved fallback or block generation; never silently substitute tango. Bound import sizes/counts, reject executable content and unsafe object keys, and validate before persistence.

Legacy songs without genre metadata resolve to the exact legacy tango policy; map existing profile strings and section/phrase style IDs, retaining unknown-value legacy behaviour where necessary. Preserve original score, lyrics, note identities, protected rests, difficulty editions, imported metadata, and current .tango backup compatibility. Migration must be idempotent and avoid mutating the source object. Profile metadata should not require renaming existing storage keys or backup extensions.

## Initial musical profiles

These are proposed editorial heuristics for musician review, not empirical or canonical definitions. Start with narrow, testable idioms rather than claiming complete genre support.

| Genre / initial styles | First musical behaviours | Initial ensemble / gaps |
|---|---|---|
| Tango / existing seven orchestra styles, milonga and vals behaviours | Exact current generation and expression; extract without stylistic changes | Existing rosters and instruments; retain all specialist techniques |
| Jazz / small-combo swing, ballad | Walking quarter-note bass with chord-tone targets and controlled approaches; shell/rootless voicings where bass present; comping syncopation, guide-tone voice leading; configurable swing performance (not a universal fixed ratio), straight/ballad alternatives; preserve written eighths | Piano, contrabass, trumpet/clarinet/voice initially; drum kit, saxophone, jazz guitar and brushes/ride patterns require capability work. Audit chord extensions, alterations and slash chords. |
| Classical / tonal chamber, lyrical Romantic | Sustained and broken-chord textures, independent inner voices, cadential voice leading, register/spacing and phrase-aware dynamics; optional style-specific contrapuntal constraints, not universal bans; no default swing or tango accent alternation | Piano, violin, flute, clarinet, contrabass initially; viola and cello, alto clef, expanded techniques and compound meter need explicit work. Treat eras/forms as separate styles rather than one classical rule set. |
| Bluegrass / traditional song accompaniment, instrumental breakdown | Alternating bass and offbeat chord chop, boom-chuck guitar, bass runs, fiddle lead/double stops and phrase fills, role rotation between breaks and accompaniment; straight/drive feel with explicit syncopation; instrument-dependent picking patterns | Violin/fiddle and contrabass reusable, guitar only as provisional nylon-based surrogate until steel-string/flatpick supported; mandolin chop, five-string banjo rolls/open-G tuning with short fifth string, steel-string guitar and appropriate playback/TAB require instrument modules. Do not model banjo as six-string guitar. |

Neutral profile: manual-first, conservative chord/bass/texture defaults, no tango-specific ornament or meter inference. Useful as a control and starting point for custom profiles. All genres must remain editable; chord substitutions or changes to melodic content are separate explicit transformations, not side effects of selecting a profile.

### Proposed implementation order within this epic

Tango compatibility and neutral control first; then jazz small combo using current instruments, classical tonal chamber using current instruments, and bluegrass accompaniment using supported parts before adding idiomatic new instruments. Jazz/classical/bluegrass are all first-wave targets; their relative order is a proposal, not a product commitment. Parallel instrument/meter work may alter the order. Prefer original short study fixtures and musician-reviewed examples.

## UI and workflow

Add Genre and Style selectors to Structure, Keys & Ensemble, with a Manage profiles entry. New-song dialog may apply profile defaults for tempo, meter, phrase length and suggested roster; all remain editable. Existing songs retain their roster, meter, harmony and written notes when selecting a profile. Show which defaults and capabilities change, and whether a profile is unavailable or has a newer revision.

Profile manager: list built-in/custom profiles, duplicate, rename, edit patterns and policy settings, validate, audition a short original study, import/export versioned JSON, delete custom library entries. Filter controls by instrument capabilities; display notation-only vs playback support. Expose advanced JSON only as an optional view, not a requirement. Reuse rhythm editor and existing roster/phrase editors rather than duplicate them.

For existing songs, selection changes future generation defaults only. Separate previewable actions for applying suggested ensemble/defaults or regenerating selected unprotected measures. Reuse shared edit command, preview, audition, cancel, stale-draft handling and atomic undo/redo; preserve unaffected parts, protected rests, manual notes and editions. Allow style variants at section/phrase scope initially; cross-genre overrides are later work once meter, instrument and conflict semantics are established.

## Delivery slices and acceptance

| ID | Deliverable | Acceptance gate |
|---|---|---|
| TA-GENRE-01 | Audit generation, style call sites, UI labels, validation and storage; freeze representative baseline fixtures | Inventory includes full/local generation, rhythm editor, playback/export and project import; baseline regression results recorded |
| TA-GENRE-02 | Typed registry, resolver, validation, legacy adapter | Existing tango output unchanged for representative projects; deterministic resolution and explicit fallback diagnostics |
| TA-GENRE-03 | Project snapshot, revision/migration and portable JSON | Legacy and new backup round trips; cross-device reproducibility; malformed/unknown inputs rejected; no data loss |
| TA-GENRE-04 | Neutral profile and management UI | Create/duplicate/edit/import/export/delete; profile switch preserves score; explicit preview and undo; custom profile with existing capabilities needs no code changes |
| TA-GENRE-05 | Jazz small-combo slice | Original swing and ballad studies; bass/voicing/rhythm tests; notation/performance timing separated; musician review |
| TA-GENRE-06 | Classical chamber slice | Original sustained and broken-chord studies; voice independence and playable ranges; phrase/cadence tests; musician review |
| TA-GENRE-07 | Bluegrass accompaniment slice | Original song and breakdown studies; offbeat accents, bass/lead roles and playable parts; clear disclosure of unavailable idiomatic instruments; musician review |
| TA-GENRE-08 | Capability expansion | Independently scoped meter and instrument work, including required notation, fingering/TAB, audio, import/export and practice acceptance |

## Verification strategy

Run npm run build and npm run test:regression; integrate new behavioural tests into existing CI rather than rely on source assertions. Record current baseline first. Compare normalized generated score events and musical metadata for existing tango styles, milonga/vals, different rosters and difficulty editions; do not normalize away real musical regressions. Use deterministic inputs/seeds where applicable. Add tests for resolution precedence, style strength, invalid/missing IDs, revision isolation, schema migration, snapshot portability, capability filtering and meter mismatch. Verify local and full generation share resolution; protect authored material and unaffected parts through switch, preview, cancel, apply and undo. Validate written rhythm, pitch range, measure sums, ties and exported notation; compare playback timing separately. Test desktop and physical iPad interaction; listen to original genre study fixtures with musicians and inspect MuseScore exports. Automated tests are necessary but do not establish stylistic authenticity or instrument playability on their own.

## Open decisions

- Exact strategy and pattern schema, version compatibility and supported meter model after source audit.
- Whether genre-level policy should support cross-genre section/phrase selection in the first release or later.
- Relative ordering of jazz, classical and bluegrass slices after capability audit; instrument priorities and musician availability.
- Where profile management lives in the existing responsive UI and how optional advanced settings are disclosed.
- Product name and branding: separate decision, not a dependency of this feature.

No runtime changes or acceptance claims are made by this design document.
