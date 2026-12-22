# Post-import score integrity review

Open **Review arrangement** from Arrange once a score has been imported. The review does not modify the import. **Important** is the initial view: range constraints, probable harmonic transcription errors, and actionable/confirmed playability findings. **All findings** exposes musical judgment, expression, estimated playability, balance, and optional style diagnostics. The same analysis is used for both views. Reports identify the chosen view.

## Melody

The section key supplies a diatonic pitch-class set. A recognized current chord can support an otherwise non-diatonic note (for example the raised leading tone of a minor dominant). Stepwise semitone passing and neighboring motion is not treated as an erroneous accidental. Without an explicit section key, the review does not use a default key as evidence.

A semitone change is proposed only when a unique adjacent in-key chord tone is playable, the complete measure's rhythm and pitch-class pattern agrees with another written melody measure in that harmonic context, and either a repeat in a further distinct measure or matching written accompaniment confirms the alternative. Two copies of a melody in one measure count as one occurrence, even when both part names are listed as evidence. Written parts supporting the original accidental veto the proposal. Simultaneous violin notes can remain unchanged provided they do not collide with the proposed pitch; pitch-linked gestures, string/finger positions, ties, unsafe overlaps, and adaptive transposition prevent speculative retuning. Repeated occurrences of the same suspect pitch in a measure form one finding. An unsupported out-of-key note is an advisory, not a correction. This is a conservative heuristic, not a general-purpose melodic or modulation model.

## Bass octave mismatch

A MusicXML export can encode the written octave of a contrabass without an explicit sounding transposition. A whole-part down-octave proposal requires at least eight imported notes, at least three out-of-range notes, every shifted note within both written and sounding ranges, and strong agreement with the lowest written piano bass note at aligned attacks (at least four and 40% of the part, more than twice the unshifted matches). Range alone never triggers an octave correction. The proposal replaces redundant range warnings in a whole-arrangement or entire-part review; a local measure-range review retains the local range checks and cannot propose a whole-part change.

## Review and apply

The grouped finding opens a note selection and musical transaction preview. Compare original and proposed audio (up to eight measures); the score stays unchanged until the user applies. A whole-part correction touches all affected measures as one accepted edit. Existing protection is honored across the affected measures, and any override must be explicit. The selected fixes use the existing protected editing and undo workflow. Exporting or dismissing a finding never changes notes.

The functional contract is `tango.reviewScoreIntegrity` in the portable Capability Studio model. The isolated arrangement diagnostic test suite includes synthetic repeat, chromatic, chord-tone, ambiguity, double-stop, octave and protection cases. No private imported scores are stored in the repository. Browser/device validation and musical acceptance remain separate from automated domain verification.
