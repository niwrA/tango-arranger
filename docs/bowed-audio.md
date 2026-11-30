# Local violin and contrabass audio

## Provenance and budget

The [bundle manifest](../public/samples/bowed-2026a/manifest.json) pins each source path and source/derived SHA-256, and the license digest for both sources:

- [VSCO 2 Community Edition, Solo Violin](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Strings/Solo%20Violin), Sam Gossner, Simon Dalzell and contributors, [CC0 1.0](https://github.com/sgossner/VSCO-2-CE/blob/440300901dfe9275fd84e0b7763af1f8443ae62e/LICENSE).
- [Meatbass](https://github.com/sfzinstruments/karoryfer.meatbass/tree/ac9e859564bda286ab5ec672d00ff1aa2fef2895), Karoryfer/Drogomir Smolken, recorded by Ludwik Zamenhof, [CC0 1.0](https://github.com/sfzinstruments/karoryfer.meatbass/blob/ac9e859564bda286ab5ec672d00ff1aa2fef2895/LICENSE).

Rebuild with `python scripts/prepare-bowed-samples.py` (Python 3, NumPy, ffmpeg). The selected 27 samples total 1,147,098 transferred bytes. Assets are mono PCM WAV at 22,050 Hz. Each arco retains its recorded attack, then loops a 0.375–0.851 second sustain excerpt, blended over 48 ms into the start of the loop. Pizzicato retains a short recorded decay with a fade. The preparation target is 0.12 RMS before peak limiting. This is level matching by measurement, not a musician-loudness comparison. Pitch anchor names are retained from the publishers. Only an unambiguous open G3 has explicit violin string metadata; other recordings are not labeled as a measured string/direction layer.

Playback preloads at most eight anchors per family and at most 16 simultaneously per audio context, prioritizing starting score notes. The decoded LRU is limited to 18 anchors and 4 MiB per context. A failing anchor has a 45-second retry backoff, not a permanent failure for the whole instrument. Content-hashed files warm versioned browser Cache Storage when available, letting the audio engine reuse them without network while the app is loaded. This does not install a service worker, promise the whole app can cold-start offline, or preload every recording. Expand the asset folder version when replacing the bank.

## What is recorded and what is modeled

- Sample mode uses recorded violin/bass arco and pizzicato attacks. The crossfaded arco loop can support sustained notes beyond source length. Note-off, bow pressure, swells, vibrato, bow changes, tremolo and slide contours are audio automation, not separate measurements. Recorded pizzicato does not loop. Staccato/marcato use different duration, accent and onset behavior, not dedicated sample layers. True releases, direction-specific samples and velocity round robins are not implied.
- No suitable anchor, long pitch trajectories far from an anchor, or sample-loading failure uses the modeled renderer. Double sirena uses both modeled contours together. Synth mode continues to work without sample requests.
- Record, Record Focus, Free Play, and optional expressive Tutor use the same bowed fingerboard and physical event adapter. Passive notation does not play input. Legacy surfaces remain until parity is validated. Existing MusicXML/MuseScore export semantics are unchanged.
- Automated comparisons check frame bounds and seams, scheduled duration (including eight seconds), expression, reference pitch, note ownership, cache size, selective stop and retry. Production Chromium tests verify actual decoded loop start in Record. No musician A/B, real iPad Safari/PWA/Pencil, hardware touch-to-sound latency, or desktop MuseScore verification is claimed.
