# Instrument-inspired interface direction

Approved design direction: Piano Black is the default comfort theme. Piano White, Tango and Bandoneon are alternative profiles, not separate layouts. The native portable companion is `.capability-studio/instrument-design-draft.json`; existing v0.4.0 specifications remain authoritative where this candidate does not refine them. No cloud adoption, implementation acceptance or device verification is implied.

## Increment 1 — piano-black library appearance
Scoped lacquer and neutral black/white palette for home/library chrome, a uniform translucent selected finish, restrained gold brand, reduced spacing, independent semantic status colors and preserved touch targets. Existing editor, notation, stage, account and workflow behavior remain unchanged. Other profiles are not yet exposed as usable runtime choices.

## Increment 2 — interaction-first Library and Programme
The interaction direction takes precedence over adding themes. Personal, Band and Manage share one base-level scope; mobile uses a native scope dropdown beside search. Personal search spans local titles, canonical works/credits and cloud copies without combining different storage identities. Band search is independent and Manage exposes band membership and invitations without granting new rights. Programme is a peer Workspace destination; choose shared or offline programmes there. The same mounted band workspace retains draft and selection across these views.

Cue edits are transactional within the selected occurrence: the pencil creates a deep copy (including references), Apply validates and replaces only that occurrence by ID, Cancel changes nothing, and reorder works while editing. Programme Save is separate and disabled until the active cue is applied or cancelled. A conflict or invalid cue does not mutate the ordered programme. The existing permission, publication and retry contracts remain in place. Add-to-programme controls can be collapsed, fairly dense icon actions retain accessible names and titles, and status meaning is independent of material.

## Subsequent increments
- Finish any remaining score-first Arrange, Practice, Perform and viewport-specific interaction refinements before adding additional themes.
- Theme selection in existing display preferences, persisting locally without changing project data: Piano Black (default), Piano White, Tango, Bandoneon. Audit all text/control/state pairs, not only a sample pair. Theme switching cannot discard a draft. Tango uses deep red textile beneath clear finish, flowing violin-maple varnish for secondary chrome, recessed gold on ebony. Bandoneon uses round pearl caps for icon actions and a compact cap plus text for labelled actions.
- Arrange, Practice, Perform: score first, contextual edit tools and compact icon controls; notation/roles/status/readability invariant; stage maximizes space and does not expose theme selection.

## Score-first interaction increment
Arrange keeps its map for orchestration, but choosing Score puts reading first: representation, selected range and review remain on one compact toolbar; edit actions are disclosed on demand and a pending edit cannot be hidden. Practice compacts inactive microphone and MIDI information while retaining accessible controls and showing active, pending and error feedback. Perform offers a direct per-part written-score action beside existing focus; Score, Diagram and Both use the same live measure and remember the explicit focus choice during the session. Ensemble cues retain their existing purpose and role colors. Additional appearance themes remain a later increment.

## Verification
Run `node --test tests/instrument-theme.cjs` plus repo CI and viewport/browser checks. Test physical mobile/tablet touch, keyboard focus, light/dark contrast, cloud and offline workflows and stage independently. The initial CSS is a scoped first increment, not a fully implemented four-theme system.
