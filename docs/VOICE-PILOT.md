# OohWoo voice pilot · 2026-12-20.4

## Try it in two minutes

Run `start-game.bat` from this checkout. Check the version on the main menu. If another copy is using port 8080, run `python tools/serve.py 8090` here and open http://localhost:8090/index.html.

1. Choose **Compare flights → Jingle Bells → C1 → Sing**. Optionally tick **Keep pitch log**. Play the 22-second refrain. Sing or hum naturally.
2. At the result, tap **Save C1 log** if you opted in. Switch to **C2**, sing the same way, then save the second log. Keep the key, volume, microphone and headphones the same.
3. Which run felt fairer? Note one time when a streak broke unexpectedly. If you want a reference, repeat using **B → B2 Arcade**. For a longer check, try Twinkle in reverse order.

The play button, in-game cue and results identify the selected flight. Pause to leave early. The comparison opens in **C1 → Practice** with the microphone off. Use pads or keys 1–6 to try the controls. Switching views keeps the last B selection until the page reloads. B1 is the first B choice.

| View | What to watch |
|---|---|
| A · Classic | Follow the gold coins. The standard Sing along judge uses timing, typical pitch and coverage. |
| B1 · Original | Guided flight with the existing spring, speed limits and easing. |
| B2 · Arcade | A short glide follows each trusted pitch. Turns start immediately, with some smoothing for wobbly notes. |
| B3 · Direct | The bird moves to the trusted pitch on the next frame. A small pitch wobble is easier to see. |
| C1 · Forgiving flight | Sing close to the original pitch. Watch for gold on accurate catches. |
| C2 · Melody flight | Begin in a comfortable key. Follow Higher, Lower and Same. The backing stays in its original key. |
| D · Karaoke lanes | Optional visual reference with the same judge as A. |

All views share the backing, chart, pitch reader and clock. All B choices use the same singing assist and scoring. Sing close to pull a coin into the beak, then follow the chevrons to tune a helped catch. Tap Chimes to mute the extra sounds. Switching to practice during a pause labels the result as practice. The comparison restores ordinary settings on exit and skips the regular flight recorder.

**Keep pitch log** is off by default. It keeps timing, pitch estimates, confidence, levels, combo and note decisions in page memory for the latest recorded voice-only run, including early exits. There is no audio or automatic upload. Save the JSON before the next recorded run replaces it. Saving, unticking the box or reloading clears the in-page copy. Mixed practice and voice runs are discarded. Only share logs privately.

## What C rewards

- Both use B2 movement and count a catch after 20% of the sounding note, capped at 145 ms. A breath of up to 110 ms can preserve progress without adding time. A capture gap breaks the hold. Silence earns zero. Movement between different notes matters. After a miss and 450 ms of observed silence during the melody, a close pitch can restart the phrase.
- C1 accepts up to two semitones either side of the target. C2 learns the difference between the first stable catch and the chart. It allows smaller and larger jumps while checking direction and a five-semitone limit around that key. It can correct an early false start once, using two consistent holds before a confirmed turn. The backing track never changes key.
- Every catch grows the combo. Gold rewards a mean absolute error of at most 65 cents during the catch in the mode's key. The C2 opening catch sets that key and earns gold. A shield saves an existing combo on one miss. The missed note still earns zero points. Five consecutive catches recharge the shield. Compare best combo and notes caught separately.
- Run `node tests/arcade-judge.cjs`, `node tests/arcade-integration.cjs`, `node tests/arcade-feedback.cjs` and `node tests/comparison-diagnostics.cjs` for the C checks. These cannot establish how singing feels on a particular phone.

Run `node tests/flight-responses.cjs` to check motion at 30, 60, 120 and 144 fps. This test supplies pitch readings directly and measures the time to cover 90% of the distance to two Jingle Bells notes. It excludes device capture and pitch estimation. Run `node tests/comparison.cjs` for the complete excerpts and scoring controls.

## What B rewards

- A catch needs trusted voice during the sounding note for 22% of its length, limited to 50–135 ms. An interruption of up to 80 ms can preserve unfinished progress. It adds no voiced time. Missing capture breaks a hold.
- The starting allowance is 145 cents. After 80 ms each on two different targets with similar signed offsets, a phrase can widen one side by up to 65 cents. The song and the displayed advice stay in the original key. Changing notes requires movement or a clear correction of a previous overshoot. Repeated pitches can be held.
- A near catch keeps the combo and earns half base credit. Great earns 0.8 and Perfect earns 1. A helped catch becomes Great once if the singer returns within 65 cents of the original target for 120 continuous ms before the note ends. The gain uses the original multiplier. It adds no second hit or combo. Very short notes can end before a correction is possible.
- The summary counts remaining assisted catches and successful corrections separately. Holding for sparks gives no extra points. Chimes are optional, last only for this page session and use the backing audio context. Test for speaker bleed on real devices.
- B measures a successful catch, not whole-note accuracy. An early catch can cut either way. A later wobble will not remove a hit, and a late correction on a very short note can go unrecognized. Compare sustained singing separately. Never rank a B score against A or D.

## Excerpts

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

## P2 and P3 · Does the flight help?

Require the same excerpt timing, exact-input points and silent results across all three views. Verify the new judge with `node tests/guided-voice.cjs`, the visible and audio response with `node tests/guided-feedback.cjs`, and the three controls with `node tests/comparison.cjs`. A held pitch may earn repeats but cannot collect the changing tune. B must label help and keep the sung pitch independent of the animated bird.

Use eight casual singers across two comfortable ranges, including karaoke avoiders. Within each range, give two people A first and two B first. Within each pair, alternate which of the two songs starts. Keep key, device, output route, orientation and volume fixed per singer. Give no steering lesson. Ask what to do on one high and one low note, what a missed coin meant and which version they would replay. Offer a voluntary replay or the chance to finish. Keep anonymous counts only. Keep ordinary confusion in the results.

Require eight complete sessions, 6/8 preferring B, 6/8 voluntarily replaying B and 7/8 understanding both corrections, plus owner voice acceptance. These are small-pilot decision thresholds. Test children separately with supervision. To assess learning, repeat a matched A clip after B and compare unassisted pitch and sustained matching against a group repeating A alone. More B points or a successful correction during B cannot establish improvement on a later unassisted attempt.

## P4 · Device and song review before release

Test real iPhone Safari, Android Chrome and desktop, including a slower phone. Check installed mode separately. Use a secure test origin for phone microphone access. The local server listens only on the PC. Check speaker and wired routes, report Bluetooth separately.

- Require zero false hits in three silent trials per supported output route, including piano and guide leakage checks. Confirm quiet singers can still start and hold notes. A failed route needs a fix or an explicit limitation for scored play.
- Test denial, retry, Off, backgrounding during count-in and singing, calls, unplugging a headset, and resuming after lock. Require no stale capture, overlapping playback, skipped notes or phantom grades.
- Measure onset and cursor response with an independent timing reference. Target median under 100 ms and p95 under 150 ms on wired routes. Check the guide, lyric and target at the start, middle and end, with no accumulating drift.
- Verify both excerpts by ear. The recording review flagged the Mandarin syllable 你 in If You're Happy around 68.26–68.55 and 97.84–98.18 s for listening. Preserve deliberate arrangement overrides. Only the owner can grant listening approval.

## P5 · Separate decision

Keep this standalone. Any future Jio Kaki trial requires an explicit scope, rights and listening review, a privacy decision and a fresh approval. Start with a cleared local excerpt. Keep voice, calibration, traces and results on-device. A later cooperative relay could let the room validate turn order and deadlines. A remote client cannot prove what someone sang. Exclude ranked outcomes, public tables and performance rewards. Test reconnect, stale actions, spectators, history and administrative views before considering a multiplayer release.
