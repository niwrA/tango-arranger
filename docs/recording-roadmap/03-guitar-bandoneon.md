# 3. Advanced guitar and bandoneon performance gestures

Status: implementation under validation; see the acceptance record below. Baseline 6e54f43bf79a9b265d1d350c07a684f2c9b35571. Delivery order 3/6; depends on accepted interfaces from phase 2; independent preparatory work may run in parallel. Existing work: TA-PLAY-17–20. Reconcile against current main before implementing; adopt completed functionality, never duplicate it. See PROJECT-BOARD.MD and the existing TA-PLAY plans.

## Goal and scope

Extend GuitarInput, BandoneonInput and existing expressive adapter rather than replacing them.

## Requirements

- Guitar optional two-hand fret-and-strum mode: fret contacts select physical positions, separate pluck/strum contacts sound strings, open/mute/let-ring explicit, grip changes during sweep deterministic. Keep tap-to-play and chord grips.
- Integrate actual tuning/capo and solver support; finger, pick and hybrid attack independent of velocity. Continuous slide/bend mode distinct from strum and scrolling; preserve validated trajectories and same-string cutoff. Do not invent unavailable sample layers.
- Bandoneon: held-button direction reversal closes prior attacks and starts correct bisonoric pitches, or explicit release/rearticulation policy; no wrong sustained pitch. Preserve custom maps, per-voice identity, short/knee/arrastre/shake and existing continuous pressure curves.
- Reuse shared event types, capture clock and audio lifecycle; document gesture semantics and fallback. Keep legacy mode until parity.

## Shared constraints

Use one semantic event contract, physical voice lifecycle and existing transport/take review. Preserve raw vs quantized timing, score protection, stable note IDs, undo, legacy project compatibility and written/sounding pitch. Keep App.vue integration-only; extract reusable components/composables and test behaviors. No unrelated refactors or new top-level workspace. Feature flags/fallback until parity. Update README and project board with actual implementation status.

## Acceptance

Test simultaneous fretting/strumming, grip changes, alternate picking, same-pitch strings, slide cancellation, capos/transposition, held-button reversal with multiple buttons, pressure replay, and stop during async audio startup. Physical iPad two-hand testing required.

Run npm run build, npm run test:regression and relevant production browser suites; wire new behavioral tests into CI. Do not claim physical-device or musician acceptance from source assertions or viewport emulation. Record actual results, unresolved limitations and migration ownership. The PR is not complete merely because UI controls exist.

## Implementation and validation record

- Advanced Guitar Record extends the existing attack engine. Fret contacts take precedence over the current chord/open/muted grip while held; each strum snapshots it at onset. Hybrid uses pick on bass strings and fingers on the treble. Alternate tuning and capo use the shared physical positioning and voicing solver. Assisted compás remains limited to standard tuning without a capo.
- Explicit slide and bend use bounded pitch waypoints in the score key. A canceled touch is not recorded. The live and take paths use the nylon model for continuous pitch instead of inventing missing sample layers. A portable project retains alternate setup metadata. Standard-tuned MusicXML/TAB retains the written pitch, omits misleading string/fret markings for altered setups, and does not promise identical external gesture playback.
- Bandoneon defaults to locking direction during a hold. Optional reversal ends all old attacks before starting any new attacks on the same timestamp, using the active layout’s pitches and current expression. Physical hold IDs remain distinct; tuner, practice controls and legacy lock are unchanged.
- Physical iPad two-hand testing and musician sign-off are not covered by automated validation.
