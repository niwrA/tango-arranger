# Instrument-inspired interface direction

Approved design direction: Piano Black is the default comfort theme. Piano White, Tango and Bandoneon are alternative profiles, not separate layouts. The native portable companion is `.capability-studio/instrument-design-draft.json`; existing v0.4.0 specifications remain authoritative where this candidate does not refine them. No cloud adoption, implementation acceptance or device verification is implied.

## Increment 1 — piano-black library appearance
Scoped lacquer and neutral black/white palette for home/library chrome, a uniform translucent selected finish, restrained gold brand, reduced spacing, independent semantic status colors and preserved touch targets. Existing editor, notation, stage, account and workflow behavior remain unchanged. Other profiles are not yet exposed as usable runtime choices.

## Subsequent increments
- Theme selection in existing display preferences, persisting locally without changing project data: Piano Black (default), Piano White, Tango, Bandoneon. Audit all text/control/state pairs, not only a sample pair. Theme switching cannot discard a draft. Tango uses deep red textile beneath clear finish, flowing violin-maple varnish for secondary chrome, recessed gold on ebony. Bandoneon uses round pearl caps for icon actions and a compact cap plus text for labelled actions.
- Library: Personal/Band/Manage scope at base level, desktop tabs and mobile dropdown beside search. Compact icon buttons with accessible names, no duplicate page headings or account prose. Clearly distinguish offline/local/cloud/pending/reference status. Preserve selected work, query and draft.
- Programme: expand editable cue at the selected occurrence, preserve draft on reorder/theme, explicit apply/cancel and separate programme save. Score optional for songs, announcements, breaks and cortinas. Keep keyboard reorder.
- Arrange, Practice, Perform: score first, contextual edit tools and compact icon controls; notation/roles/status/readability invariant; stage maximizes space and does not expose theme selection.

## Score-first interaction increment
Arrange keeps its map for orchestration, but choosing Score puts reading first: representation, selected range and review remain on one compact toolbar; edit actions are disclosed on demand and a pending edit cannot be hidden. Practice compacts inactive microphone and MIDI information while retaining accessible controls and showing active, pending and error feedback. Perform offers a direct per-part written-score action beside existing focus; Score, Diagram and Both use the same live measure and remember the explicit focus choice during the session. Ensemble cues retain their existing purpose and role colors. Additional appearance themes remain a later increment.

## Verification
Run `node --test tests/instrument-theme.cjs` plus repo CI and viewport/browser checks. Test physical mobile/tablet touch, keyboard focus, light/dark contrast, cloud and offline workflows and stage independently. The initial CSS is a scoped first increment, not a fully implemented four-theme system.
