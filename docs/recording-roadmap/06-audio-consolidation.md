# 6. Violin/bass audio realism and unified input acceptance

Status: implementation under validation. Baseline 6e54f43bf79a9b265d1d350c07a684f2c9b35571. Delivery order 6/6; depends on accepted interfaces from phase 5; independent preparation may run in parallel. Existing work: TA-PLAY-10–14, 22; TA-VIOLIN-SAMPLES-26, TA-AUDIO-26. Reconcile against current main before implementing; adopt completed functionality, never duplicate it.

## Requirements
- Audit actual arcoSustain, pizzicatoSamples, expressiveAudio, sample banks and room routing before changing code. Verify licensing, redistribution and attribution per recording, pin source revision and hashes. Compare candidates for violin/bass arco, pizzicato, staccato/marcato, tremolo, bow changes, slides and dynamics. Prefer measured/recorded attacks, crossfaded sustain loops and natural release; label modeled approximations, never invent sample layers.
- String-aware sample selection where metadata supports it, bounded preload/cache, offline asset versioning, consistent loudness and fallback; preserve tuning, per-part mix, reverb, mute, stop, expression curves, note-off and long held notes. Loudness-matched A/B with musicians. Measure transfer, memory and startup.
- Consolidate remaining interactive Record/Focus/Learn/Tutor/Free Play surfaces behind canonical family components and typed adapters, keeping passive diagrams and MIDI/mic paths. Remove legacy only after demonstrated parity. Complete ownership inventory, extract coherent session/transport code, no arbitrary App.vue line-count target.
- Physical iPad Safari/PWA and Pencil, portrait/landscape, desktop keyboard/mouse, measured touch-to-sound latency/jitter and offline. Record browser/device versions and actual results; MusicXML/MuseScore check for expressions and explicit limitations.
## Acceptance
Test long arco 0.2–8 s, pizzicato, repeated notes, swells, pitch trajectories, same-string retrigger, stop/mute tails, missing assets and cache budget. Document listening and device results separately from automated tests.

## Shared constraints and completion
Use one semantic event contract, physical voice lifecycle and existing transport/take review. Preserve raw vs quantized timing, score protection, stable note IDs, undo, legacy project compatibility and written/sounding pitch. Keep App.vue integration-only; extract reusable components/composables. Feature flags/fallback until parity. Update README and project board with actual status. Run npm run build, npm run test:regression and relevant production browser suites; wire new behavioral tests into CI. Do not claim physical-device or musician acceptance from source assertions or viewport emulation.

## Implementation record

- See [bowed audio credits, scope, and measured asset budget](../bowed-audio.md). Local CC0 banks switch between recorded arco and pizzicato, use pre-crossfaded loops, and retain the physically modeled fallback. Separate true bow direction, tremolo, spiccato and release layers are not shipped.
- Record and Record Focus share the same DigitalInstrumentSurface. Explicit Free Play and expressive Tutor now share that bowed fingerboard and typed physical attack/release/pressure/pitch adapter. Learn demonstration, arrangement, and bowed take review use the same bowed playback engine. Piano keeps its proven Record wrapper over the same Tutor key geometry; legacy keys and mouse, MIDI and microphone paths remain accessible.
- Automated checks cover prepared asset digests and numeric loop seams, playback/reference pitch, attack and release scheduling, long arco, pizzicato, a pressure swell and pitch gesture, repeated same-string cutoff, selective stop/mute, separate sampling contexts, cache limits and missing-anchor recovery. Physical iPad, Pencil, touch-to-sound latency on hardware, desktop MuseScore inspection, and musician listening sign-off are not claimed.
