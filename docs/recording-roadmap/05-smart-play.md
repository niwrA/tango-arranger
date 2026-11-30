# 5. Harmony-aware Smart Play across instrument families

Status: specification only; implementation pending. Baseline 6e54f43bf79a9b265d1d350c07a684f2c9b35571. Delivery order 5/6; depends on accepted interfaces from phase 4; independent preparation may run in parallel. Existing work: TA-PLAY-09, 21. Reconcile against current main before implementing; adopt completed functionality, never duplicate it.

## Requirements
- Shared current beat-level lead-sheet harmony resolver, including slash bass, no-chord, borrowed chords, written/sounding transpose and changes within a measure. Optional key/scale/chord highlighting; free chromatic input default, pitch restriction only opt-in.
- Piano/guitar playable chord strips, existing guitar solver and compas; bandoneon real button/direction constraints; violin playable double stops and melodic targets, not impossible chord stacks; contrabass root/third/fifth/approach pads, marcato 2/4, sincopa, walking, milonga, vals, 3-3-2 as appropriate to meter/genre. Voice/wind/brass accessible pitch pads and expression.
- Explicit Manual/Pattern and Play/Record modes, documented beat boundary start/stop, existing loop and tempo transport; record only audible generated attacks with actual timing and articulation. No background generation in passive score following.
- Reuse style/rhythm/voicing algorithms, difficulty, register, current orchestration and user locks; never silently change existing notes. Reuse shared components across Record, Focus, Learn/Tutor and explicit Free Play.
## Acceptance
Test mid-bar chord changes, slash chords, transposition, unsupported meters, physical voicing constraints, pattern cancellation, looping, recording parity, manual override and no score mutation in Play. Test existing guitar compas parity.

## Shared constraints and completion
Use one semantic event contract, physical voice lifecycle and existing transport/take review. Preserve raw vs quantized timing, score protection, stable note IDs, undo, legacy project compatibility and written/sounding pitch. Keep App.vue integration-only; extract reusable components/composables. Feature flags/fallback until parity. Update README and project board with actual status. Run npm run build, npm run test:regression and relevant production browser suites; wire new behavioral tests into CI. Do not claim physical-device or musician acceptance from source assertions or viewport emulation.
