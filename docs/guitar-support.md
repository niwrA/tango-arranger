# Nylon-string guitar

The first target is six-string guitarra criolla in standard tuning:
E2–A2–D3–G3–B3–E4 (low to high). The project stores sounding pitches.
Guitar staff notation is written an octave above them. A string hint narrows
physical placement; it does not transpose the note. Never revoice a protected
or manually authored chord implicitly. Older projects keep the same roster.

## Start a project

On Home, open **Farol de papel** (solo tango, 4/4), **Dos pasos**
(bandoneon/guitar milonga, 2/4), or **Vuelta al río** (guitar trio vals, 3/4).
Each opens a new editable local copy. The melodies, chords and study names
were made for Tango Arranger; there are no borrowed charts or recordings.
The studies illustrate the generator, rather than transcribe a historical
performance. To build your own roster, use **Structure, Keys & Ensemble →
Orchestra roster**. The five guitar lineups are editable starting points;
none replaces the seven-part factory default.

## References and musical scope

- [La guitarra en el tango rioplatense: recursos de acompañamiento al canto (Universidad Nacional de La Plata)](https://sedici.unlp.edu.ar/handle/10915/166525)
  documents guitar accompaniment approaches including low-string lines and
  the changing roles of strummed and plucked chords.
- [Las guardias del tango (Universidad Nacional de La Plata)](https://sedici.unlp.edu.ar/bitstream/handle/10915/190548/Documento_completo.pdf-PDFA.pdf?isAllowed=y&sequence=1)
  provides broader historical and rhythmic context. App patterns are heuristics:
  a named pattern represents a rhythm family, not a canonical performance.


## Playback, practice and editing

Performance and Practice show realized frets, with current and upcoming
positions. A displayed Focus TAB position is a cue, not full engraved rhythm.
Use MIDI to practise a complete attack; use the microphone for one note
or a six-string tuner. The tuner honors the guitar part's A4 reference.
On-screen input can require the suggested string and fret or just the pitch.
A recorded unison keeps its two explicit string identities when both are known.

Use the editor's Guitar touch/voicing/position actions for strokes, written
arpeggios, fingering and explicit revoicing. Protected material is skipped by
default; preview a revoicing before applying. The Arrangement Review reports
unrealizable notes and overlaps without replacing written material. Voicing
and passage search are bounded models, not guarantees of human reach or
musical phrasing.

The guitar rehearsal sound is synthesized offline (no sample download).
See [sound and supported techniques](guitar-audio.md) and
[arranging heuristics and limits](guitar-arranging.md).

## Notation and limits

Guitar notation and score entry keep concert pitch in the project; the guitar
staff's written notes are one octave above concert. Supported string, fret,
finger and technique marks carry through MusicXML and project round trips.
Optional MusicXML TAB is separate from the sounding staff and its duplicate
notes are silent cues; the export reports unresolved fret assignments instead
of guessing. Third-party notation apps may import alternate TAB as unlinked or
handle the cues differently. Native MSCZ contains standard guitar notation,
not a linked TAB staff.

Not live-tested on a physical iPad or Apple Pencil, with a real MIDI guitar,
with a guitar teacher/player, or with actual acoustic strings/microphone in
this release. Physical setups, capo and alternate tunings are not persisted
per part, despite the domain model accepting setup parameters. Acoustic
chords are not recognized polyphonically. Some advanced left/right-hand
gestures and nuances are reduced to auditable model approximations.
