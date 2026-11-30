# 4. Unified recording takes, overdub and punch recording

Status: specification only; implementation pending. Baseline 6e54f43bf79a9b265d1d350c07a684f2c9b35571. Delivery order 4/6; depends on accepted interfaces from phase 3; independent preparatory work may run in parallel. Existing work: TA-PLAY-03, 12, 16; TA-EDIT-CORE. Reconcile against current main before implementing; adopt completed functionality, never duplicate it. See PROJECT-BOARD.MD and the existing TA-PLAY plans.

## Goal and scope

Extend existing Note Editor Record/Focus, CaptureTakePreview, captureTakeReview and capture timing; no separate DAW or clock.

## Requirements

- Inventory existing loop/count-in/backing, merge/replace, raw/snapped review, latency and MIDI/mic capabilities; retain all working behavior. One authoritative recording session and transport, extracted incrementally from App.vue.
- Explicit Replace (selected part/range only), Overdub (merge by stable note identity, resolve collisions), New take (non-destructive alternative); default non-destructive. Loop iterations become separate named takes with audition, compare, discard, select/commit; no score mutation until Apply.
- Punch in/out within selected range; monitor pre/post roll, clamp or split boundary-crossing notes consistently, preserve existing material outside range. Clearly show armed part, backing/mute, loop position, count-in and mode.
- Raw monotonic timestamps and quantization independent of written duration; editable expression curves using common schema, latency compensation and input monitoring. Preserve pitch/technique, tie, physical identity and tempo changes. MIDI polyphonic; microphone pitch capture remains monophonic unless a separately validated polyphonic algorithm exists.
- Add compact timeline of take/part regions, accessible transport, cancellation and unsaved draft warning; persist takes only via versioned project schema with size bounds. Atomic undo and protected measures respected. Audio waveform tracks explicitly out of scope.

## Shared constraints

Use one semantic event contract, physical voice lifecycle and existing transport/take review. Preserve raw vs quantized timing, score protection, stable note IDs, undo, legacy project compatibility and written/sounding pitch. Keep App.vue integration-only; extract reusable components/composables and test behaviors. No unrelated refactors or new top-level workspace. Feature flags/fallback until parity. Update README and project board with actual implementation status.

## Acceptance

Tests for loop boundaries, punch crossing, overdub collisions, stale drafts, protected material, cancel/undo, raw vs quantized replay, input latency calibration, tempo automation, project round-trip and backing isolation. Browser transport tests plus real device latency measurements.

Run npm run build, npm run test:regression and relevant production browser suites; wire new behavioral tests into CI. Do not claim physical-device or musician acceptance from source assertions or viewport emulation. Record actual results, unresolved limitations and migration ownership. The PR is not complete merely because UI controls exist.
