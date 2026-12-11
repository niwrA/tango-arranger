# Bandoneon browser synth: reed response

The band's existing modeled Bandoneon voice should respond to pressure,
direction and articulation without changing the note, its grid position,
the reference tuning or the user's mix. The same voice is used for arrangement
playback, Practice preview, layout audition and playable input.

This is perceptual tuning, not a physical solver or a transfer function
measured from a particular instrument. The [AMI Simulation research](https://github.com/niwrA/ami-simulation)
motivated listening for clearer lower-reed harmonics and different behaviour
under pressure, not copying research code, coefficients, or recordings.
The fundamental and octave stay locked to the written pitch and its movements.
Direction changes the cached reed spectrum, not the tuning; the second reed
fills in after the first has started moving. Staccato and reversal tails
remain short; sustained release is gentler without washing into the next note.

The existing node topology is unchanged: two native oscillators per pitch,
the existing gains and one filter. Up to twelve periodic waves are cached per
audio context (one upper and five low-reed profiles per direction), with no samples, worklet or event-time network access. Runtime
pressure changes adjust the upper reed and filter on the existing smooth
control schedule. No new controls or saved project fields.

Independent checks: compare opposite directions on the same concert A,
measure pressure-driven loudness and upper-partial growth, confirm a short
tap is audible without a lingering tail, and render an eight-note chord in
real Web Audio. For musical acceptance on the target device, compare the same
short bass taps, mid/high slurred line, and swell under matched playback levels.

Short notes in the upper register get a brief lift from the existing filter.
It grows gradually as pitch rises and sounding duration shortens, then settles before note-off.
Lower notes and ordinary sustained or held notes keep the original response;
an explicit Short attack uses the same lift during live input and replay.

The volume rises more promptly and briefly peaks above its sustained level,
independently of treble brightness. The existing amplitude ramp returns to
the same held level. Knee and arrastre keep their authored accent shapes.

Bandoneon and bowed parts share the tango score gates: staccato sounds for
28% of the written length, marcato-staccato for 58% with a stronger attack,
unless the author overrides the gate. Detached bandoneon notes lean off
after the attack and finish with a 7 ms reed cutoff, not the sustained
52 ms tail. The score, onsets and authored gates are unchanged. Lowering
Practice speed keeps the authored detachment; clipping a sustained note
at a preview boundary does not create a short-note attack.

The lowest left-hand notes gain more upper-reed content under firm bellows
pressure, with a slight unevenness in reed balance during the first 100 ms.
The effect tapers out toward the middle register and doesn't detune either reed.

The lowest register also adds a few upper partials to the low reed itself.
The fundamental and octave tuning are unchanged and the mid/treble use
the original waveforms. The variants share the same two oscillators.
