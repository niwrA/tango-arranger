# Nylon-string guitar playback

Guitar and numbered Guitar parts use a [nylon sample bank](#nylon-recordings) in Samples mode, with an original offline model for everything the pilot does not cover. Synth mode uses that model for all guitar notes. Guitar never substitutes a piano recording. The model excites the modes of a plucked string at a chosen point, damps high overtones faster than low ones, and shapes the spectrum with broad body resonances. A brief, deterministic attack transient and a velocity-dependent low-pass filter bring out the pluck. It is a rehearsal timbre, not a measured or brand-specific guitar.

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

## Nylon recordings

**Playback engine → Samples** can use all 348 licensed [Meta Nylon Guitar](https://github.com/facebookincubator/Meta-open-sound/releases/tag/meta-nylon-guitar-v1.0.0) takes. The recordings cover six strings chromatically from open through fret 18, plus fret 19 on both E strings, in fingerstyle, light pick, and firm pick. Normal plucks, strums and let-ring prefer the exact physical position, then a sample at most two frets away on the same string. Pick layers can substitute for each other, not for fingerstyle. Invalid or unavailable positions, damping, tremolo, hammer-ons/pull-offs, slides, and harmonics use the offline model. An unprepared live tap is immediate rather than waiting for any asset.

The browser only warms the notes used in the score and a small default set. A preparation makes at most 48 asset requests and waits at most 1.8 seconds; the decoded cache is limited to 32 MiB. Temporary failures retry individually on a later preparation after 30 seconds; a running arrangement keeps its original routing. Select **Synth** to bypass all recorded sounds. Previously warmed notes can be reused during the same app session, but there is no separate offline-download UI yet.

The [bundled manifest](../public/samples/meta-nylon-guitar-pilot/manifest.json) records the [pinned upstream revision](https://github.com/facebookincubator/Meta-open-sound/tree/e2ff154845994fe4135becc4d5b857c19f172784/systems/instruments/meta-nylon-guitar), CC0 1.0 license, source take names and per-file source and output SHA-256. The publisher’s Ogg previews are converted to mono MP3 at 44.1 kHz, capped at 3.4 seconds with an ending fade. The 348 MP3s total 5,264,751 bytes (about 5.02 MiB); only the bounded list is decoded in a session, not the whole bank.

```sh
node scripts/verify-meta-nylon-pilot.mjs --full           # hashes every bundled take
node scripts/verify-meta-nylon-pilot.mjs --full --upstream # also audits against the pinned release archive
node scripts/prepare-meta-nylon-full.mjs                 # Node, ffmpeg, unzip; explicitly prepares the full bank
```

For offline verification use `--archive=/absolute/path/to/upstream.zip`. Neither normal playback nor the build downloads from the source publisher. There has not yet been a musician's loudness-matched A/B or a measured physical Safari/iPad latency trial.

## Capo and muted touches

In Samples mode the physical string is unchanged by capo or retuning. The engine matches its sounding pitch to the closest loaded recording for that same string. Muted playing uses a short, low-pass-filtered recording when available, not a separate recorded muted layer. Unsupported continuous live gestures and missing samples still fall back to the model.

## Room reverb

Open **Playback tools → Room reverb**, or **More workspace actions → Audio → Room reverb** on compact screens. Choose Dry, Room, Studio, Milonga or Hall, and adjust the amount. Settings are stored on the device; Dry starts without a convolver. The rooms are generated stereo impulse responses, not measurements of real venues. Stopping or changing performance focus flushes the previous room tail. Instrument playback and Learn's Listen use the effect; count-ins, direct held-note monitoring and native review meter destinations stay dry. No score data is changed.
