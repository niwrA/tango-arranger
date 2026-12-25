# Smart Musician Studio notation engine (0.1.0)

First extraction of a format-independent, offline written-score planner. It is
currently vendored in Tango Arranger pending the independent Studio package
repository and release contract. It has no runtime dependencies.

## Contract v1

* 480 integer ticks per quarter note; binary 30-tick grid and exact 10-tick
  subdivisions for supported 3:2 tuplets.
* `normalizeNotationInterval` projects authored timing without mutation and
  returns endpoint deltas. A collapsed event is an explicit error, never a
  silently dropped note.
* `planNotationMeasure` accepts uniquely identified intervals already clipped
  to a single measure and voice/staff. It returns contiguous written segments,
  including actual rests, nominal type/dots, balanced 3:2 tuplet markings and
  the identities of every sounding source interval.
* Format adapters encode this plan as MSCX or MusicXML; MXL wraps MusicXML
  unchanged and engraving preview uses the same MusicXML path.
* Playback timing, instrument range, pitch, and source event data remain
  authoritative in the caller.

## Next contract increments

Move staff/voice assignment, canonical pitch/clef and source identity, tie and
slur relationships into one semantic score projection. Keep format-specific
engraving and metadata in adapters, not the domain plan. Caller-specific
instrument policy remains injected. Release versioned artifacts and pin a
compatible Studio version in consumers after ownership/contract setup; retain
cross-format regression tests at every release.
