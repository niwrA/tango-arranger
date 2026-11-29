# Nylon-string guitar playback

Guitar and numbered Guitar parts use a [small nylon sample pilot](#optional-nylon-recordings-pilot) in Samples mode, with an original offline model for everything the pilot does not cover. Synth mode uses that model for all guitar notes. Guitar never substitutes a piano recording. The model excites the modes of a plucked string at a chosen point, damps high overtones faster than low ones, and shapes the spectrum with broad body resonances. A brief, deterministic attack transient and a velocity-dependent low-pass filter bring out the pluck. It is a rehearsal timbre, not a measured or brand-specific guitar.

| Score marking | Internal audio |
| --- | --- |
| Default / pluck | Short attack and natural decay; score gate, articulation and velocity apply. |
| Down/up stroke | Rolls a written chord from bass to treble or treble to bass. Uses assigned string order when all strings are known, otherwise pitch order. Onset offsets scale with rehearsal/score tempo without moving the written notes or extending their releases. |
| Damp | Shorter, darker attack. A known same-string reattack also cuts the predecessor's tail. |
| Let ring | Gives the natural decay up to 1¼ extra beats, bounded by the selected playback window or next known same-string attack. It cannot turn a plucked note into a sustain. |
| Tremolo | Measured re-plucks, approximately four per beat with small alternating accents; constrained at extreme speeds for overlap and performance. |
| Hammer-on / pull-off | A gentler left-hand-like attack when the preceding audible note is close, on the same known string, and moves in the indicated direction. Otherwise normal pluck. This is a crossfade approximation, not a continuous physical fretted-string model. |
| Slides | An explicit approach or target moves the sounding pitch continuously. Basic glissando playback is not a retabulation tool. |
| Natural harmonic | A lighter, cleaner tone at the **stored sounding pitch**. It does not convert fret-node symbols into an octave or overtone. |
| Right-hand p/i/m/a | Subtle attack-color hint, not a differentiated four-finger performance. |

Left-hand finger numbers, barre indications and fretboard positions alone remain notation and guidance; they do not create extra notes, bends or pitch changes. There is no modeled sympathetic resonance, per-string acoustic measurement or detailed rasgueado stroke technique. Exported MIDI uses the receiving device's patch rather than this Web Audio model. Previewing an isolated marked note does not play its unwritten neighbours.

The same renderer drives Performance, instrument preview, Learn Listen and on-screen guitar taps, Note Editor audition/loop, and raw or edited recording audition. Live mix changes and focus mute affect active modeled voices; stopping a musical pass cancels queued plucks as well as active ones.

## Optional nylon recordings pilot

In **Playback engine → Samples**, Guitar and numbered Guitar parts can play 36 bundled [Meta Nylon Guitar](https://github.com/facebookincubator/Meta-open-sound/releases/tag/meta-nylon-guitar-v1.0.0) recordings: open and fifth fret on each of the six strings, in fingerstyle, light pick, and firm pick. When a score supplies a string, the sample must match that string, fret and **sounding** pitch. For an unassigned string the normal position suggestions provide the lowest-fret candidate; the renderer never retunes a recording from a different string/fret to cover a gap. An invalid fret/string after transposition falls back to the model. Tuning-reference changes still adjust the frequency as they do with the model.

This covers normal plucks (also chord strokes built from plucks), not full neck sampling. No attack hint defaults to fingerstyle. An explicit pick uses light/firm by velocity; a loud fingerstyle note never silently turns into a pick. Sustained special techniques, damping, let ring, tremolo, hammer-ons/pull-offs, slides, and harmonics still use the model. Pick-light can cover a missing pick-firm at the same position; missing/invalid/unavailable assets and other locations fall back to synthesis. Stop, gain, focus mute, and routing share the same renderer for both sources. Select **Synth** to bypass all recordings. An unprepared first live tap is immediate with the model rather than waiting on downloads. Previously decoded assets can be reused during the same open app session without a network; this is not a downloadable offline guitar library.

The [bundled manifest](../public/samples/meta-nylon-guitar-pilot/manifest.json) records the [pinned upstream revision](https://github.com/facebookincubator/Meta-open-sound/tree/e2ff154845994fe4135becc4d5b857c19f172784/systems/instruments/meta-nylon-guitar), CC0 1.0 license, original take names, per-file source and output SHA-256, and preparation parameters. Source is the publisher's mono OGG previews, transcoded to mono 44.1 kHz MP3, capped at 3.4 seconds with a quarter-second end fade when they exceed the cap. The bundled audio is 587,210 bytes (about 574 KiB); the pilot cache keeps at most 36 decoded buffers shared by the app's player contexts. Compare the bundled assets locally with:

```sh
node scripts/verify-meta-nylon-pilot.mjs
node scripts/verify-meta-nylon-pilot.mjs --upstream  # adds the pinned license/source/release checks
```

This pilot does not complete TA-GUITAR-17–21. Full neck coverage, comparison with other candidate libraries, a musician's loudness-matched A/B, physical Safari/iPad audio, per-device timing and memory measurement, and a separate offline-download workflow remain open.

## Expanded sample preparation and room effects

Normal plucks and let-ring now prefer the exact physical sample, then a recording on the same string within two frets. Pick layers can substitute for each other, not fingerstyle. Model fallback is retained for special gestures. The model now varies decay by physical string/fret and uses three subtle deterministic attack variants. Recorded velocity also influences the low-pass response.

The Playback tools menu includes room presets and amount, stored on the device. Native Web Audio convolution uses a generated stereo decay (not a measured room response). Dry is the default. Main instrument voices and Learn preview use a shared room bus per context; explicit review outputs and click/monitor paths can remain dry. Reverb tails naturally outlast note release. Verify stop, focus mute, iPad and browser behavior before release.

To prepare an expanded local MP3 library from the pinned CC0 upstream manifest, run `node scripts/prepare-meta-nylon-full.mjs` with Node and ffmpeg on PATH. It writes the expanded bank under the existing sample directory; review the manifest and assets before committing. The shipped pilot remains unchanged until those binary assets are generated and reviewed. The existing pilot-only verification script is deliberately unchanged; the expanded bank has its own generation checks. Full-bank loading and memory budgeting require further work before making this the default deployment.
