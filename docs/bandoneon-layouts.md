# Bandoneon factory keyboards and pitch ranges

Ranges are sounding MIDI pitches (middle C is C4, MIDI 60) and come directly from each button pair in the selected keyboard. The Ensemble setting is per part. The default is the 142 Rheinische layout, including its playable bass register, not the narrower arranging preference.

| Model | Buttons L / R | Left-hand pitches | Right-hand pitches | Source |
| --- | --- | --- | --- | --- |
| 142 Rheinische (tango) | 33 / 38 | C2–B4, without B♭4 | A3–B6, without B♭6 | [Bandonionfabrik 142 chart](https://bandonionfabrik.de/instrumente/grifftabellen/142.pdf) |
| 152 Rheinische extended (Gutjahr) | 37 / 39 | B1–B4 | G♯3–B6, without B♭6 | [Klaus Gutjahr's Argentinian system](https://www.klausgutjahr.de/argentinisches-system.html) and [its keyboard chart](https://www.klausgutjahr.de/images/Argentinisch.jpg) |
| 144 Einheits (German) | 35 / 37 | C2–B♭4 | G3–A6, without G♯6 | [Bandonionfabrik 144 chart](https://bandonionfabrik.de/instrumente/grifftabellen/144.pdf) and [Omar Caccia's opening/closing diagrams](https://www.omarcaccia.com/wp-content/uploads/2024/02/layout-bandoneon-144-einheits.pdf) |
| 146 Peguri (unisonoric) | 33 / 40 | F♯2–C♯5 | A3–B6 | [Bandonionfabrik Peguri chart](https://bandonionfabrik.de/instrumente/grifftabellen/146p.pdf) |

The buttons were checked by hand against the source charts, in chart orientation. The 142 pitch pairs were checked against the maker's published chart and against the 71 corresponding positions in Gutjahr's base 142 system. The 152 uses Gutjahr's actual five extended positions, not a generic 152 chart from another builder. In his chart the underlined capital H is B1, while plain H is B2 and B/b is B♭. The 144 pitch pairs and button IDs were checked against the factory PDF and the independent open/close diagrams above. Peguri matches the factory tables; its schematic uses the wider treble gaps in the older chart, and each button keeps its pitch in both directions.

Positions follow chart rows and major gaps, not calibrated distances or finger reach. Use the chart on your own instrument if the disposition differs. Numbered 142 button IDs are retained in its 152 extension. For 144 the printed numbers and symbols are kept. The extra unnumbered Gutjahr buttons and the Peguri rows use stable app position IDs rather than purported engraving or fingering numbers.

**Player view.** The default view follows the maker's chart. In a physical Bandoneon Performance Focus, open **Chart** (or the rotate icon on phones). The same **Bandoneon keyboard view** options are in Learn settings and next to the Bandoneon surface selector in Record. Rotate either hand independently by 90° clockwise or counterclockwise, or 180°. Labels stay upright. These are viewing choices, not a factory-calibrated player pose; use the turns that match the way you see your instrument. The setting is saved on this device and shared by Learn, Performance and Record. It never changes button assignments, pitches, or position data in the song, and **Restore chart view** returns both hands to the source orientation.

These are specific layouts, not exhaustive definitions of every model sold with that key count. Pitch ranges include either bellows direction. A known pitch does not certify that a chord or passage is playable in one direction or with a given fingering. An explicit written staff is retained; otherwise a pitch available to just one hand is assigned to that hand and shared pitches use the display split.

Selecting a different model does not rewrite imported notes, protected measures, or saved copies. Changing the model affects newly generated material and the playable-note checks. Saved scores can still show existing out-of-model notes so they can be reviewed deliberately.

The bundled *Hasta Siempre Amor* removed the unplayable held D1 in the opening of each bandoneon part (measure 2). The valid D2s in both parts at measure 74 and the opening piano bass were retained. All example arrangements are checked by `node tests/bandoneon-range.cjs`.


## Bellows capacity and rearticulation

The estimated air budget uses polyphony, pressure and the written performance tempo (including ritardandos, a tempo returns and timed fermata stretch), not recorded airflow. The planner first tries to find a route without inserting capacity-driven reattacks. If that overflows, it can try one additional reversal in a continuous group that is playable in both directions. It considers nearby note boundaries or whole beats, leaves a short shared release before changing direction, and reattacks sustained pitches with a valid assignment. It only uses these changes if the estimated overflow improves; authored direction and button choices, continuous pitch gestures, and the written score are preserved.

This is a bounded search, not a guarantee of playability. It does not search multiple capacity-driven cuts within one continuous group, model the air valve, estimate an indefinite wait for a singer cue, or adapt the written plan to changes in rehearsal speed. Fixed-tempo practice and editor loops still plan at nominal tempo. When a group still exceeds the estimate, Arrangement Review retains the capacity warning. The performance scheduler itself places reattacks on the expressive score clock.

The **Est. open** readout in Performance and in Learn's **Listen to notes** uses the planned travel: 0% is fully closed and 100% fully open. It holds through rests and release gaps, and shows a dash before a playable note or after an unresolved assignment until a new playable frame begins. Learn uses the selected preview and its fixed tempo. The readout does not measure hardware bellows position or pressure, and there is no position estimate while playing manually on screen or recording.
