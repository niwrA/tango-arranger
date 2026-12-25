# Smart Musician Studio notation engine (0.1.0)

First extraction of a format-independent, offline written-score planner. It is
currently vendored in Tango Arranger to preserve the existing offline build.
The candidate authoritative source is now [Smart Musician Studio](https://github.com/niwrA/smart-musician-studio-backend/pull/1)
(commit `6c486ad2d2ca328158ec0ba4a426bea8327875f3`, source blob
`8c845a46fc81fff176e1d21b0869eab8c4e5c033`). It has no runtime dependencies.
Do not independently evolve this copy; switch to a reviewed, immutable private
package release when the release and compatibility gates are complete.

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
