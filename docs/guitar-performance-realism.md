# Guitar performance realism — proposed phase 2 design

Status: planned, not implemented. Builds on the first guitar release (PR #66 and follow-ups). Track delivery in [PROJECT-BOARD.MD](../PROJECT-BOARD.MD). Preserve current guitar functionality and outstanding physical-device/MuseScore/musician acceptance.

## 1. Geometry and ergonomics (TA-GUITAR-13, 14, 20)

Extend guitarFretboard.ts and guitarVoicing.ts rather than introducing a separate model. For scale length L (mm), fret n lies at x(n)=L*(1-2^(-n/12)) from the nut. Distance between two frets is the difference of these coordinates. For a capo, map relative frets to absolute physical frets before calculating distance. Use configurable scale length, nut/bridge string spacing and fret limit; account for neck taper and upper-neck access as approximations. A 650 mm scale is an illustrative classical-guitar default, not a universal instrument measurement.

Distinguish hard physical constraints (string occupancy, valid fret, incompatible locked fingers) from soft ergonomic costs (finger-pair distances, stretch, orientation, barré length, shifts, wrist/upper-position difficulty, available time). Do not invent universal anatomical thresholds: start with transparent, configurable heuristic profiles and calibrate with players. Keep existing difficulty presets and legacy project behavior compatible; provide optional per-part geometry, tuning, capo and player reach settings with versioned validation and deterministic defaults. Never silently change protected pitches, timing or authored fingering.

## 2. Right-hand technique and coupled planning (TA-GUITAR-15, 16)

Argentine tango guitar uses a range of fingerstyle, plectrum and pick-and-finger techniques. Do not prescribe fingerstyle as the universal tango default. Support Auto, Fingerstyle, Plectrum (púa), and Hybrid (púa y dedos) at part level, with explicit phrase or note overrides where supported. Separate attack technique from velocity and written rhythm.

| Mode | Available actions | Constraints and costs |
|---|---|---|
| Fingerstyle | p, i, m, a; tirando/apoyando; thumb bass; arpeggios; tremolo | One finger per simultaneous independent attack; alternation, crossings, rest-stroke interference, damping and preparation |
| Plectrum | Down/up, alternate/economy picking, strum/sweep | Pick cannot independently attack multiple strings at exactly the same instant; modeled sweep offsets are playback expression, not changes to written rhythm |
| Hybrid | Pick held by thumb/index; middle and ring pluck independently, optional little finger only as explicit supported profile | Thumb/index cannot also pluck independently while holding the pick; allow picked bass or melody with plucked upper notes; account for pick direction, available fingers and string order |

Example: Am with picked A2 (string 5 open) and E3 (string 4 fret 2) alternating on beats 1 and 3, with C4 (string 2 fret 1) and E4 (string 1 open) plucked together by m/a on beats 2 and 4. A simultaneous picked bass and two finger-plucked treble notes is also a valid hybrid attack. This is an illustrative texture, not a canonical transcription. Test the same pattern at different tempi and in tango, milonga and vals.

Extend guitarPassagePlan.ts with bounded deterministic joint search (or a staged search with feedback): each candidate left-hand shape is evaluated against feasible right-hand attack assignments and held strings. Cost balances geometry, hand shifts, finger availability, picking direction, crossing, alternation, rhythmic preparation and damping. Account for tied/let-ring notes, adjacent string interference, reattacks, chord/strum grouping and tempo. Report unresolved locks/search limits, do not claim global optimality or human feasibility. Preserve pitch and written timing in fingering-only mode; explicit revoice is separate. Keep manual technique/assignment locks and protected editions; use shared musicalEdit preview, audition, cancel, apply and undo. Reuse resulting performance events in generator, editor, Focus, Performance, Tutor and export. Distinguish derived suggestions from persisted authored metadata; audit MusicXML/MSCZ and portable round trips, document unsupported technique marks.

## 3. Free sample-library evaluation (TA-GUITAR-17)

Primary candidate: [Meta Open Sound — Meta Nylon Guitar](https://github.com/facebookincubator/Meta-open-sound/tree/main/systems/instruments/meta-nylon-guitar). Published specifications describe CC0 material, physical string mappings and finger-plucked plus light/firm picked recordings (reported 348 samples, 116 positions). These are candidate specifications, not verified asset acceptance. Pin upstream revision, inspect actual licence for audio and mappings, verify redistribution/modification and provenance, enumerate actual string/fret coverage and sample formats, and audition the recordings before bundling. Do not assume three technique layers equal three fingerstyle velocity layers. Compare alternatives:
- [FreePats acoustic guitar](https://freepats.zenvoid.org/Guitar/acoustic-guitar.html)
- [University of Iowa Musical Instrument Samples](https://theremin.music.uiowa.edu/)
- [Nylon Plucks](https://soundspool.com/sounds/nylon-plucks)

Verify each candidate's actual licence, rights, recording quality, coverage and download/decode size independently. No assets imported by this design PR. Prefer public-domain or explicitly redistributable assets; include source/version/checksums/licence and attribution even when optional. Do not use proprietary free-to-play instruments without redistribution rights. Coordinate with TA-AUDIO-LIB-26; Meta piano evaluation may be a separate follow-up, not part of this guitar scope.

## 4. String-aware sampled and hybrid audio (TA-GUITAR-18, 19)

Keep the existing original offline modal synthesis in guitarAudio.ts. Add a manifest-driven sample resolver and shared event renderer; reuse guitarPlayback.ts scheduling, mix, tuning reference, articulation and same-string cutoff. Resolve by actual string identity/fret or sounding pitch, attack type (pick vs finger), and available dynamic layer within that type. If string is unknown, prefer a deterministic documented playable choice or model fallback; never fabricate a fingering in the score. Natural harmonics must not resolve to the stopped pitch at the touch fret. Same-pitch physical unisons must retain independent string voices.

A soft picked note and loud finger-plucked note remain different techniques. Pick intensity may select light/firm recordings; finger dynamics use gain/filter if only one layer exists. Do not invent round robins, muted/harmonic samples or distinct finger recordings. Preserve fingerstyle, plectrum and hybrid as performance modes independent of audio backend. Backend options: Auto/hybrid sample-first, modeled-only, and sampled preference with explicit fallback. Avoid conflating hybrid picking with hybrid audio rendering.

Keep natural decays, individual note/string release, same-string retrigger damping, let-ring, stroke ordering and rehearsal timing. Unsupported articulations (e.g. natural harmonics, continuous slides, detailed rasgueado) use the existing model or a documented approximation; avoid abrupt gain/timbre changes at backend transitions. Use Web Audio sample pitch/reference correction, bounded decoded cache, on-demand/preload per arrangement, cancellation-safe scheduling, explicit offline download and asset versioning. Test supported browser codecs and provide compatible encoding as required; measure actual transfer size, memory, first note latency and mobile performance before choosing defaults. All audio paths (arrangement, Learn Listen, taps, editor audition, recording review) must share routing and stop/mute behavior. No network dependency for modeled playback.

## 5. Acceptance and benchmarks (TA-GUITAR-21)

Build deterministic tests for geometry/capo, stretch across neck positions, constraints and locks, simultaneous finger and pick assignments, rest strokes and held notes, search bounds, same-pitch different strings, sample mapping and missing assets, attack/velocity independence, audio cancellation and legacy project round trips. Integrate with full regression and CI. Benchmark generated studies (Farol de papel, Dos pasos, Vuelta al río), plus mixed hybrid passages, dense chords and longer scores. Record unresolved-note rates, shifts, physical reach costs, planner time/memory and audio load/latency. Compare loudness-matched modeled vs sampled audio and obtain musician feedback on timbre, compás, difficulty and idiom. Do not claim measured improvements until tests are performed. Verify physical iPad/Safari/Apple Pencil, desktop Chrome/Safari, offline behavior, real guitar/MIDI where relevant, and actual MuseScore import; keep previous outstanding acceptance visible.

## Delivery order

Geometry and ergonomics (13–14) and sample evaluation (17) can proceed independently. Right-hand model (15) precedes joint search (16). Sample routing (18) follows evaluation and attack-event design; hybrid audio (19) follows routing. Introduce persistent setup (20) with geometry and migration tests. Benchmark/acceptance (21) throughout. Update README.MD and PROJECT-GOALS.MD as implementation ships; no runtime behavior changes in this planning PR.
