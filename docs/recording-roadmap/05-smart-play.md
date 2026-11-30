# 5. Harmony-aware Smart Play across instrument families

Status: implementation under validation. Baseline 6e54f43bf79a9b265d1d350c07a684f2c9b35571. Delivery order 5/6; depends on accepted interfaces from phase 4; independent preparation may run in parallel. Existing work: TA-PLAY-09, 21. Reconcile against current main before implementing; adopt completed functionality, never duplicate it.

## Requirements
- Shared current beat-level lead-sheet harmony resolver, including slash bass, no-chord, borrowed chords, written/sounding transpose and changes within a measure. Optional key/scale/chord highlighting; free chromatic input default, pitch restriction only opt-in.
- Piano/guitar playable chord strips, existing guitar solver and compas; bandoneon real button/direction constraints; violin playable double stops and melodic targets, not impossible chord stacks; contrabass root/third/fifth/approach pads, marcato 2/4, sincopa, walking, milonga, vals, 3-3-2 as appropriate to meter/genre. Voice/wind/brass accessible pitch pads and expression.
- Explicit Manual/Pattern and Play/Record modes, documented beat boundary start/stop, existing loop and tempo transport; record only audible generated attacks with actual timing and articulation. No background generation in passive score following.
- Reuse style/rhythm/voicing algorithms, difficulty, register, current orchestration and user locks; never silently change existing notes. Reuse shared components across Record, Focus, Learn/Tutor and explicit Free Play.
## Acceptance
Test mid-bar chord changes, slash chords, transposition, unsupported meters, physical voicing constraints, pattern cancellation, looping, recording parity, manual override and no score mutation in Play. Test existing guitar compas parity.

## Shared constraints and completion
Use one semantic event contract, physical voice lifecycle and existing transport/take review. Preserve raw vs quantized timing, score protection, stable note IDs, undo, legacy project compatibility and written/sounding pitch. Keep App.vue integration-only; extract reusable components/composables. Feature flags/fallback until parity. Update README and project board with actual status. Run npm run build, npm run test:regression and relevant production browser suites; wire new behavioral tests into CI. Do not claim physical-device or musician acceptance from source assertions or viewport emulation.

## Implementation record

- Smart Play resolves beat-level harmony from the same symbols and guitar chord colors as the lead sheet, with independent concert transpose, explicit slash bass, chromatic fallback and silence when no chord is active. The 2/4, 3/4 and 4/4 menu offers meter-appropriate patterns. Pattern slots reuse the rhythm engine and orchestra style; the stock guitar pattern path reuses the compás planner. Alternate guitar tunings/capo still use the existing fretboard's own suggestions, not automatic Smart Play patterns.
- Pads use actual bandoneon button identities and a fixed explicitly selected direction, adjacent reachable violin double stops, piano inversions, bass approaches and voice/wind/brass single pitches. No bellows reversal is implied by a generated bandoneon pattern; switch the direction manually between takes. Pitch restrictions are opt-in for on-screen Record; incoming MIDI and mic are deliberately unaffected.
- Record and Record Focus share the recording clock and editor take path. Pattern Play replaces only that part's backing while active and never writes notes. Pattern Record captures from the audible-attack queue, respects punch/loop partitioning, and does not mutate the score until Apply. Stop cancels pending attacks; manual playing can continue above the pattern. There is no automatic generation in passive Performance or Tutor.
- Explicit Free Play and Tutor use the same manual pads; Tutor evaluates single-note practice and does not play generated chord stacks. Hardware playability and listening acceptance require separate physical rehearsal.
