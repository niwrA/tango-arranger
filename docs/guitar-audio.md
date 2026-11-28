# Nylon-string guitar playback

Guitar and numbered Guitar parts use an original offline model in both audio modes, rather than the piano sample bank. No guitar audio files, recordings or licenses are bundled or fetched. The model excites the modes of a plucked string at a chosen point, damps high overtones faster than low ones, and shapes the spectrum with broad body resonances. A brief, deterministic attack transient and a velocity-dependent low-pass filter bring out the pluck. It is a rehearsal timbre, not a measured or brand-specific guitar.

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
