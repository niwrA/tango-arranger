# 1. Violin and contrabass expressive input

Status: implementation under validation; see the acceptance record below. Baseline 6e54f43bf79a9b265d1d350c07a684f2c9b35571. Delivery order 1/6; first feature. Existing work: TA-PLAY-08, 21. Reconcile against current main before implementing; adopt completed functionality, never duplicate it. See PROJECT-BOARD.MD and the existing TA-PLAY plans.

## Goal and scope

Shared BowedStringInput with family-specific tuning/range; violin G3 D4 A4 E5, bass E1 A1 D2 G2 sounding (written octave handled by existing notation).

## Requirements

- Compact Record and Focus use the same component, with explicit tap-to-play and two-hand fingerboard + bow modes. Keep legacy fallback until parity.
- Pizzicato pluck and release; arco starts on bow contact with selected finger positions, stops on release; direction reversal rearticulates only when explicitly selected. Open-string and independent voice IDs, physical same-pitch unisons, valid double stops, no impossible same-string simultaneous pitches.
- Bow speed/direction and explicit expression slider are controllable proxies, not measured physical force. Record bounded timestamped expression, vibrato and slides using existing gesture models; avoid ambiguous scrolling/gesture recognition. Keep explicit sirena/portamento/vibrato modes and tango articulations.
- Bass: accessible low-register navigation, pizzicato damping, arco and marcato; preserve current string order. Violin: double stops, tremolo and existing sirena/latigo; distinguish notation-only features.
- Reuse existing capture adapter and renderer; extend semantic attack/release/expression fields only as necessary, with migrations and transposition/export semantics. Add live monitor that matches take playback.

## Shared constraints

Use one semantic event contract, physical voice lifecycle and existing transport/take review. Preserve raw vs quantized timing, score protection, stable note IDs, undo, legacy project compatibility and written/sounding pitch. Keep App.vue integration-only; extract reusable components/composables and test behaviors. No unrelated refactors or new top-level workspace. Feature flags/fallback until parity. Update README and project board with actual implementation status.

## Acceptance

Test held notes, double stops, same pitch on different strings, bow release/reversal, pizzicato damping, gesture classification, cancellation, count-in and loop boundaries, transposition and portable round trip. Test phone/tablet/desktop; physical iPad multitouch remains required.

Run npm run build, npm run test:regression and relevant production browser suites; wire new behavioral tests into CI. Do not claim physical-device or musician acceptance from source assertions or viewport emulation. Record actual results, unresolved limitations and migration ownership. The PR is not complete merely because UI controls exist.

## Implementation and validation record

- Violin and contrabass use the same input in compact Record and Focus. Tap to play includes pizzicato with release damping; Fingerboard + bow supports one or two adjacent selected strings, optional reattack on direction reversal, and a separate expression slider. The legacy fingerboard is still available.
- Independent physical voices use the existing capture transport and take review. The action stores sounding-input pitches in score key; it uses the established bow marks, tremolo, portamento and sirena models. Bow expression is a bounded control, not sensor data.
- Portable projects retain the recorded contour. MusicXML prints standard bow marks and carries the curve and string identity as Tango-specific metadata; other notation apps may ignore those fields. Pitch gestures and playback remain an approximation.
- Physical iPad/Safari multitouch and subjective acoustic realism are not signed off here. Phase 6 is the separate sample and audio realism effort.
