# 2. Expressive piano recording input

Status: implementation under validation; see the acceptance record below. Baseline 6e54f43bf79a9b265d1d350c07a684f2c9b35571. Delivery order 2/6; depends on accepted interfaces from phase 1; independent preparatory work may run in parallel. Existing work: TA-PLAY-06, 21. Reconcile against current main before implementing; adopt completed functionality, never duplicate it. See PROJECT-BOARD.MD and the existing TA-PLAY plans.

## Goal and scope

Reusable PianoInput, retaining existing PianoKeyboardStrip mappings and MIDI/sustain behavior.

## Requirements

- Responsive 88-key reach via register navigation; optional split with independent hand ranges and explicit staff assignment; keep black/white key hit geometry and accessible keyboard alternatives.
- Polyphonic held contacts, drag glissando with release/retrigger, independent voice IDs and pointer cancellation. Explicit velocity control and optional position-derived proxy, no hardware pressure assumption.
- Sustain pedal (momentary and toggle accessible modes), note-off versus sounding release; pedal up releases only unheld voices. Preserve actual performance data or explicitly document approximations in notation/MusicXML.
- Chord strip hooks to shared Smart Play contract (manual chords in this phase; automatic harmony in phase 5). Record individual attacks, no artificial chord note collapse.
- Use existing note editor Record, Focus, timing and review; no separate clock. Maintain external MIDI input/output and distinguish local monitoring from external output.

## Shared constraints

Use one semantic event contract, physical voice lifecycle and existing transport/take review. Preserve raw vs quantized timing, score protection, stable note IDs, undo, legacy project compatibility and written/sounding pitch. Keep App.vue integration-only; extract reusable components/composables and test behaviors. No unrelated refactors or new top-level workspace. Feature flags/fallback until parity. Update README and project board with actual implementation status.

## Acceptance

Test chords, repeated notes, black-key glissando, independent hands, sustain across loop/stop, pedal cancellation, 88-key navigation, MIDI parity, raw/snapped review and protected edits. Verify touch and keyboard accessibility.

Run npm run build, npm run test:regression and relevant production browser suites; wire new behavioral tests into CI. Do not claim physical-device or musician acceptance from source assertions or viewport emulation. Record actual results, unresolved limitations and migration ownership. The PR is not complete merely because UI controls exist.

## Implementation and validation record

- Reuses the playable piano geometry and transport in compact Record and Focus. Direct position-to-velocity is opt-in; it does not claim to measure force. The legacy piano surface remains available.
- A split keyboard assigns the staff explicitly; each hand can page independently across the 88 keys. Manual chord controls stack individual attacks, using the same lifecycle as individual keys. Automatic harmony choice remains phase 5.
- The local live monitor keeps each key contact independent. The same take pedal lane as MIDI stores separate key-off and pedal transitions; draft audition uses it and Apply attaches its spans to the score. Legacy MusicXML pedal marking cannot express every pedal movement independent of notes. Timing and native score editing continue to use the existing transaction and protected-measure checks.
- Physical iPad/Safari and hardware MIDI were not exercised here. The browser test uses Chromium at phone, tablet and desktop widths; the existing MIDI suite still covers the MIDI path.
