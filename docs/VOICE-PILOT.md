# OohWoo voice pilot · 2026-12-20.1

## Try it in two minutes

Run `start-game.bat` from this checkout. Check the version on the main menu. If another copy is using port 8080, run `python tools/serve.py 8090` here and open http://localhost:8090/index.html.

Choose **Compare flights → Jingle Bells → Sing** and allow microphone access. Try each view once. Sing or hum the same way each time. The guide plays the refrain twice. Use Twinkle if you prefer lyrics. Pause to leave a run. **Practice** uses the six touch pads or keys 1–6 without requesting a microphone. Switching to practice during a pause labels the result as practice.

| View | What to watch |
|---|---|
| A · Classic | Follow the coins with the bird. This is a comparison control with the shared HUD. |
| B · Guided flight | Follow the path and its holds. A close, trusted voice gets a small visual pull toward the line. |
| D · Karaoke lanes | Match the bars at the white line. The trace shows pitch, the underline shows a matching stretch and the bird stays out of the way. |

All three share the same **Sing along** judge, selected key, song clock and rewards. The letter C was reserved for a pure karaoke concept. The pilot includes the hybrid D instead. The direction above the field describes the **next** note. The lower instruction describes **now**. “Last note” shows the previous result. A momentary match cannot guarantee a sustained hit. The comparison uses the current key settings and restores the ordinary game choices on exit. Comparison attempts skip flight recording. Never use participant recordings for the preference test.

Twinkle uses the existing 42-note Quick play and its original lead-in. Jingle uses events 46 through 96, zero-based, from the 97-note full practice. Moving these together by 19.20 s gives a 2 s piano lead-in and a 21.8 s clip. No earlier verse is rendered. The usual 1.7 s launch delay is separate. Jingle's Short practice starts with the verse and is a different test.

## P0 · Isolate the microphone problem

Use **Play**, outside Compare flights, on a PC with the local server. Select **Christmas Songs → Jingle Bells → Melody practice → Sing accurately** and keep the microphone on. This mode is for measuring capture. Keep the same microphone, key, distance, room, guide and volume setting. Confirm that plugging in headphones does not change the input.

1. Play once through speakers. Stay silent for notes 1–4, then sing from note 5 to the end.
2. Repeat with wired headphones. Note the time of the worst unexpected jump or miss in each run.
3. Wait for each results screen. The local server keeps numeric logs in `debug-logs/`. Do not commit or share the files publicly. To compare, pass the first and second filenames in order.

```powershell
node tools/compare-voice.cjs debug-logs/speakers.json debug-logs/headphones.json
```

Substitute the actual filenames. The first four notes span 2.0–3.2 s of song time. Check false hits separately from the remaining 93 notes. Also inspect the seven notes at 30.8–33.5 s. Compare detected frames, quiet or aperiodic frames, loudness and actual note grades. Speaker-only hits during requested silence suggest leakage. Coverage changing with the output route warrants repeating in reverse order. The logs cannot establish what the singer intended, whether the room was silent, the true pitch or mouth-to-screen latency.

Completed regular runs now include `noteGrades` in chart order. Older logs provide rounded observations once per render. The command marks their reconstructed grades as estimates. The 98-note version predates the revised Jingle tune. Never compare that version directly as a matched trial. No audio is recorded by the flight logger.

## P1 · Engineering checks

- Keep one active input stream. Denial, late permission, mute, a stopped track, an interrupted context and a hidden tab must leave a clear route to retry or practice. Pause stops capture and suspends the song. Returning requires explicit resume.
- Live sampling runs on a 12 ms main-thread timer. Capture clock readings establish freshness. Audible backing time places observations on the chart. A frozen analyser clock cannot earn holds. Missing intervals, unconfirmed attacks and a disconnected early hold cannot prove a hit. Main-thread stalls still lose observations. The timer is neither the physical capture latency nor an audio-thread guarantee.
- Grades must agree for identical timestamped input at 30, 60, 120 and 200 fps. Digital silence gets no singing credit. Check computed guide bounds against 80–1600 Hz. Setup is optional and its comfortable range is advisory.
- Flight retains the spring, silence grace and glide. Test a fast downward handoff and low pickups on wide charts. Grades in the three pilots never use bird position. Ordinary coin and hybrid modes retain their separate collision rules.
- Render a piano buffer for the selected part only. The selected note timings, source charts, playback rate and musical clock remain authoritative. Check all six carols in both part lengths and after toggling back.

Run the Node suites in `tests/` (excluding the harness), plus `python tests/chart-builder.py` and `python tests/chart-refinement.py`. The chart test needs the existing local original Twinkle MP3. The synthetic pitch suite writes its timing report. Run it in a disposable test copy to avoid replacing stored evidence.

## P2 and P3 · Decide which view is worth keeping

Before comparing preferences, require identical scores for the same input across all three views. Verify the cue responds on the next rendered frame, a miss stays associated with its own note and silence or one held pitch cannot collect a changing melody. The clean vocal stem and digital controls exercise timing and wiring. The deciding evidence comes from people.

Use eight casual singers in two self-selected comfortable ranges. Include karaoke avoiders. Keep settings fixed within each person. Start with a fresh browser profile without a prior voice setup, choose a comfortable key per song and use the same device, output route, volume and orientation for all views. Use the complete pilot clips. Each row is one session.

| Slot | Register | Views | Song order within each view |
|---|---|---|---|
| 1 | Lower | A B D | Twinkle, Jingle |
| 2 | Higher | D B A | Jingle, Twinkle |
| 3 | Lower | B D A | Jingle, Twinkle |
| 4 | Higher | A D B | Twinkle, Jingle |
| 5 | Lower | D B A | Twinkle, Jingle |
| 6 | Higher | A B D | Jingle, Twinkle |
| 7 | Lower | D A B | Jingle, Twinkle |
| 8 | Higher | B A D | Twinkle, Jingle |

Ask singers to sing or hum comfortably. Give no steering lesson. Ask how to correct one high and one low example in each view, with no coaching. Ask what a miss meant. Offer an optional replay or the chance to finish, then ask which view they would choose again. Keep anonymous counts of first voluntary sung replay, preference versus A and both directions correct. Allow ties and no preference. Replace equipment failures and withdrawals, retain ordinary confusion or poor performance. Require eight complete sessions, **6/8 preferring the candidate over A, 6/8 voluntarily replaying it and 7/8 getting both corrections right**, plus owner voice acceptance. Otherwise keep the control and retest. These are decision thresholds for a small pilot. Check children separately with supervision.

## P4 · Device and song review before release

Test real iPhone Safari, Android Chrome and desktop, including a slower phone. Check installed mode separately. Use a secure test origin for phone microphone access. The local server listens only on the PC. Check speaker and wired routes, report Bluetooth separately.

- Require zero false hits in three silent trials per supported output route, including piano and guide leakage checks. Confirm quiet singers can still start and hold notes. A failed route needs a fix or an explicit limitation for scored play.
- Test denial, retry, Off, backgrounding during count-in and singing, calls, unplugging a headset, and resuming after lock. Require no stale capture, overlapping playback, skipped notes or phantom grades.
- Measure onset and cursor response with an independent timing reference. Target median under 100 ms and p95 under 150 ms on wired routes. Check the guide, lyric and target at the start, middle and end, with no accumulating drift.
- Verify both excerpts by ear. The recording review flagged the Mandarin syllable 你 in If You're Happy around 68.26–68.55 and 97.84–98.18 s for listening. Preserve deliberate arrangement overrides. Only the owner can grant listening approval.

## P5 · Separate decision

Keep this standalone. Any future Jio Kaki trial requires an explicit scope, rights and listening review, a privacy decision and a fresh approval. Start with a cleared local excerpt. Keep voice, calibration, traces and results on-device. A later cooperative relay could let the room validate turn order and deadlines. A remote client cannot prove what someone sang. Exclude ranked outcomes, public tables and performance rewards. Test reconnect, stale actions, spectators, history and administrative views before considering a multiplayer release.
