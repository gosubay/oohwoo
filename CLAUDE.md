# CLAUDE.md — OohWoo

A single-file mobile browser rhythm game where you control a bird by singing into the microphone.

## What this is

**OohWoo** is a Flappy-Bird-style game played by singing. High pitch = fly up, low pitch = fly down, silence = glide down. Pipes are timed to melody notes (Twinkle Twinkle Little Star). Tropical rainforest theme.

Everything lives in one file: `index.html`.

## Running it

```bat
start-game.bat          # double-click: starts the local server (tools/serve.py) + opens browser
```

Or manually:
```bash
python tools/serve.py 8080
# then open http://localhost:8080/index.html
```

Use `tools/serve.py`, not `python -m http.server`: it stops the browser showing an old saved copy of
the game, and it saves each run's flight log (see "Version label and flight recorder").

**Must use `localhost` — `file://` blocks microphone access in Chrome.**

## Architecture

- Single HTML file (`index.html`) — all game logic, rendering, and audio
- Web Audio API: `getUserMedia` → `AnalyserNode` → autocorrelation pitch detection
- Canvas 2D rendering: parallax background, animated bird, vine pipes
- `requestAnimationFrame` game loop at 60fps
- Keyboard/touch/mouse fallback when mic unavailable

## Key constants and functions

- `MIN_FREQ = 80, MAX_FREQ = 800` — global detection window (covers low male to high child voices)
- `playerMinFreq` / `playerMaxFreq` — personal calibration, saved to `localStorage`
- `freqToRatio(freq)` — maps player's calibrated range to 0–1 bird height
- `freqToNoteName(freq)` — Hz → "C3", "G4" etc. using MIDI math
- `voiceLabel(minHz, maxHz)` — returns "Bass 🎸", "Tenor", "Soprano 🎵" etc.
- `initMic()` — called on song card click (user gesture), not page load
- `ensureMicRunning()` — resumes suspended AudioContext

## Where the game is published (checked 2026-12-22)

- Live game: <https://oohwoo.galvingames.workers.dev/> (Cloudflare). **Pushing to `main` on GitHub publishes
  it by itself** within a minute or two; there is no publish command. Details: `docs/CLOUDFLARE.md`.
- A second copy is at <https://gosubay.github.io/oohwoo/> (GitHub Pages, also from `main`).
- After a push, open the live address and check the menu shows the new "Version ...".
- The Jio Kaki copy of OohWoo is a separate project. Fix this one first (Galvin, 2026-12-22).

## Microphone: echo cancelling stays OFF (rule set 2026-12-22)

- **Rule: the microphone is opened raw** (`MIC_ECHO_CANCELLING` in `index.html`, used by `initMic`): no echo
  cancelling, no noise suppression, no automatic gain. Do not turn echo cancelling back on.
- Why: the browser's echo canceller removes from the microphone whatever matches the music the page is
  playing. A voice singing that tune in tune matches it, so the better the player sang, the less the game
  heard. Measured with the bench below, same synthetic singer, Jingle Bells (Melody practice, 97 notes):

  | Microphone hears | Echo cancelling | Notes hit | Voice heard while a note was due |
  | --- | --- | --- | --- |
  | singer + music from speakers | on | 41 of 97 | 51% |
  | singer + music from speakers | off | 96 of 97 | 93% |
  | singer only (headphones) | on | 55 of 97 | 54% |
  | singer only (headphones) | off | 95 of 97 | - |

  Galvin's real run of 2026-12-08 (39 of 98 hit, voice heard 49%) shows the same thing: his voice at full
  loudness, cut to dead silence within 50 ms of arriving on the note, twice in a row on "Jingle bells".
  The octave misreads the overtone guard was built for (voice read at 3x or 4x its pitch) also appear only
  with echo cancelling on (10% of readings on, 0% off): they were a side effect of it.
  The fixed game itself (build 2026-12-22.1, its own settings, singer + music): 97 of 97.
- Twinkle (Full song, 84 notes, the real vocal recording as the singer), score out of 100:

  | Microphone hears | Echo cancelling on | Echo cancelling off |
  | --- | --- | --- |
  | singer only (headphones) | 61 (72 notes hit) | **96** (82 notes hit) |
  | singer + music from speakers | 55 (73 hit) | 61 (78 hit) |

- **Second problem:** music reaching the microphone from loudspeakers cost about as much (96 down to 61
  above). Since build 2027-01-02.3 the game takes its own music away itself: see "Speaker leak" below.
- To compare on any device without a new version: add `?echo=on` to the address. Every flight log records
  the setting actually in force (`mic.settings.echoCancellation`).
- **Not checked on a phone or with a real microphone:** the bench uses a real Chrome and its real sound
  processing, but a file instead of a microphone and a simulated leak (the music 60 ms late, quieter).

## Speaker leak: the game takes its own music out of the microphone (added 2027-01-02)

- **Why it was needed:** without headphones the microphone hears the song, and the song contains the tune.
  Worst part, missed in December: **"Hear my guide melody" is on by default** and plays the exact tune as a
  tone over every recorded song. With the judge of 2027-01-02 (any octave, late notes allowed, weak readings) and
  without this fix, nobody singing gets Pitch 91 on Twinkle, 98 on Row Your Boat and 100 on Jingle Bells.
- Code: the `SPEAKER LEAK` block in `index.html` (`leakClean`, called by `detectPitch`). Everything a song
  plays passes `tapBacking`, so the game knows exactly what left the speaker. It finds how late that
  arrives, learns how this speaker and room colour it, subtracts it, and ignores what is left if it is under
  0.4 times the music's loudness (`LEAK_GATE`, 8 dB down; log reason `music`).
- **A real phone leaves far more behind than the first bench assumed** (Galvin's Android, 2027-01-02, build .3:
  silent Jingle Bells hit 82 of 97, left-over typically 0.31 of the music). Its speaker turns its own loudness up
  and down. Since build .4: (a) the copy of the music follows that with one number, fitted over 50 ms
  (`leakFollow`); never give it more freedom, or it starts to copy voices; (b) tracking is called lost when the
  copy explains too little, judged only in moments that should be mostly music (`LEAK_DEAF`); (c) once tracking is
  found, the stretch before it is heard again and notes the music alone had hit are taken back (`leakReview`,
  `takeBackMusic`). The bench room `android` is fitted to that log.
- **Rules.** (1) It is not the browser's echo cancelling and must never act like it: it learns slowly, and
  a moment with a loud left-over (somebody singing) hardly counts. Any change here must keep the `steady`
  and `recorded` singers of the bench level with headphones. Tried and removed the same day: forgetting
  faster when it "fits badly" (to follow a moved phone) cost the recorded voice 12 points.
  (2) On headphones it stays off and the reader gets the raw microphone: grades are identical note for note.
  (3) It knows the sound being played, never the chart or the note due.
- Any new sound played during a song must go through the `speakers` node of `playBackingTrack`, or the
  microphone hears it as a voice (the comparison flights' chime does not, and is not taken away).
- When the music drowns the voice the microphone line reads "🎧 Music too loud · lower it or use headphones" (`updateLeakHint`: under a quarter of the due time heard, over about 3 s).
- `?leak=off` in the address switches it off for comparison. Every flight log carries `leak` (seconds on,
  delay, hint time), `guide`, and per frame `music` (its loudness at the microphone); `flight-report` prints them.
- **Measure:** `node tools/mic-bench/leak-bench.cjs` (before and after, about a minute; needs ffmpeg),
  `--hard` for awkward cases, `--wav` to make a file for `run.cjs`. Test: `node tests/speaker-leak.cjs`.
  First version, Pitch out of 100, build 2027-01-02.3 (music as loud as the voice, pretend phone speaker):

  | | Headphones | Speaker before | Speaker now |
  | --- | --- | --- | --- |
  | Twinkle, nobody sings | 0 | 91 (81 of 84 notes) | 0 (0 notes) |
  | Row Your Boat, nobody sings | 0 | 98 (100 of 100 notes) | 2 to 7 (3 to 7 notes) |
  | Jingle Bells, nobody sings | 0 | 100 (97 of 97 notes) | 8 (8 notes) |
  | Jingle Bells, singer 3 semitones wrong | 11 | 74 | 12 |
  | Twinkle, low voice | 98 | 95 | 98 |
  | Twinkle, high voice, music 6 dB louder | 98 | 95 | 98 |
  | Twinkle, recorded voice | 99 | 98 | 99 |
  | Row Your Boat, recorded voice | 92 | 98 | 93 |

  The good singers' "before" figures mean little: the speaker was singing the notes for them.
- A moment ignored as music must also lose its weak reading (`weakFrequency`), or the judge hears the piano there.
- Build 2027-01-02.4 on the bench's `android` phone, Pitch out of 100 (in brackets, build .3):

  | Case | Now | Build .3 |
  | --- | --- | --- |
  | Nobody sings: Jingle Bells / Silent Night / Twinkle / Row Your Boat | 10 / 8 / 1 / 6 | 78 / 91 / 39 / 33 |
  | Nobody sings, phone moved in the middle | 16 | 92 |
  | Voice as loud as the music: Twinkle recorded / Row Your Boat recorded | 99 / 89 | 98 / 94 |
  | Voice half as loud as the music: Jingle Bells / Twinkle recorded | 99 / 88 | 100 / 93 |
  | Voice a quarter as loud as the music: Jingle Bells | 46 | 99 |

  Build .3's figures for the soft voices were flattered: its speaker was singing for them.
- **Limits, measured:** a voice a quarter as loud as the music loses about half its score (the message shows); desk
  speakers in an echoing room still give a silent player about 37.
- **How loud people are, from Galvin's logs:** his voice 0.16 to 0.25, the music 0.009 at the volume he usually plays
  (15 to 26 times), but 0.055 in the loud silent run (about 3 to 4.6 times). A singer 3 to 6 times softer than he is
  would then be at 0.5 to 1.5 times the music. That is an estimate: no soft singer has been measured.
- **Build .4 has not been tried on a phone or with a real voice.** Cost: about 1 ms per reading on a PC.

## Microphone bench (added 2026-12-22): test the real browser sound path without singing

- `tools/mic-bench/make-mic-file.cjs` writes a WAV with a synthetic singer singing a carol's chart, with or
  without the game's own piano mixed in as speaker leak. `tools/mic-bench/run.cjs` opens a throwaway Chrome
  (temporary profile, your own Chrome is untouched) that uses the WAV as its microphone, plays the song on
  the local game and prints the notes hit. The run saves a normal flight log.

  ```bash
  python tools/serve.py 8080                                                   # the game, in another window
  node tools/mic-bench/make-mic-file.cjs mic.wav jinglebells full 0.25 0.5     # voice 0.25, leak 0.5
  node tools/mic-bench/run.cjs mic.wav game                                    # game = the game's own settings
  node tools/mic-bench/run.cjs mic.wav on                                      # force echo cancelling on
  ```
- The music plays out loud for the whole song. With `muted` as the last word echo cancelling has nothing to
  cancel and the comparison shows nothing (measured: 96 of 97 either way).
- Use it before claiming any change to microphone handling or the pitch reader works. Tests in `tests/`
  feed the game clean pitch numbers and cannot see this kind of fault: they all passed while the real
  game lost half the voice.

## Scoring, Timing, SS and the voice check (Galvin, 2027-01-02)

Galvin: "in karaoke the main thing is more of the pitch and less of the timing", "isn't the voice for the
singer's vocal range and not specific to the song?", "let's add SS". Tests: `tests/note-judgement.cjs`,
`tests/singer-first.cjs`. Measured on his own six flight logs of that day.

- **One final score out of 100: 75% Pitch, 25% Timing** (Galvin, 2027-01-02: "75/25"; `performanceSummary`,
  `FINAL_PITCH_SHARE`). The results page shows that number and its letter, Pitch and Timing small under it, and
  what the combo earned as "Combo points". Coin modes and comparison flights have no timing.
- **The right note counts in any octave** (Galvin, same day; `nearestOctave`), on screen as in the score. A
  semitone, a fifth or a tritone out is still wrong. Not in comparison flights.
- **Pitch.** `gradeNote` takes a note wherever it fits best from 0.10 s early to 0.20 s
  late. The way in (first 30%, 0.15 s at most) is free. Of the rest: 65% within 35 cents Perfect, 50% within
  65 Great, 35% within 90 Good. "Sing along" is easier: 65/90/120 cents and 60/40/25%.
- **Short notes are easier** (Galvin, 2027-01-02; `noteGradesFor`): from 0.30 s down to 0.12 s the pitch limits
  widen by up to a quarter, never past 95 cents, and the part to be held shrinks by up to 40%. His three runs of
  that day, final score: Chan Mali Chan 83 to 86, Humpty Dumpty 81 to 85, Little Bunny 75 to 78; short notes
  missed: 32 to 22 of 257 (rule tested alone). The same voice against a wrong tune: a semitone off gains 5 points
  and stays at 26 to 46 for pitch, three or more off gains 2 at most. Length-weighted points were tried: 1 point, not used. More delay
  allowance does not help: his measured 129 ms is already at or near the best.
- **Short bars are drawn over the room there is** (`singBarEnd`, looks only): in those three songs 90 of 153 bars
  under 0.2 s ended where the singer let go, typically 0.3 s before the next note. The chart is not padded.
- **Skipping a note is not paid for by the next one.** Where the next note is the same pitch, a voice past
  the end of its own note counts only if it carries on from inside it (`voiceOf`).
- **Timing** (`timingSummary`, `noteOffset`) counts the notes that were hit, and for nothing the missed ones
  that were sung in tune but well before or after their place (`driftedNotes`): he rushed a phrase of Little
  Bunny by 0.45 s, lost the notes and still had an A for Timing. The whole stretch has to fit at one shift.
- **Weak readings** (`weakPitch`, `weakReading`, `PITCH_WEAK_CONFIDENCE`): low notes and quick words under
  music narrowly fail the reader. Its best guess goes to the judge, only while somebody is singing. Recorded
  singers an octave down, quiet, under loud music: Pitch 72 before, 90 after, over eight songs; the music
  alone stays F (27 at most), and so does a singer a semitone out. `weakHz` in the flight log is that guess.
- **Ranks**: from the final score: SS 98 or more with nothing missed, "Sing accurately" only; S 95, A 85,
  B 75, C 65, D 50. His good runs give A, B, A, A and B, his deliberately bad one F. He chose this over a
  stricter version. Do not tighten it without asking him.
- **Mic delay** (`micDelayFor`): what the microphone delivers was sung about 0.12 s earlier on his phone. The
  voice is judged at the moment it was sung; keys, touch and the comparison flights have no allowance. The
  voice check measures it with three beeps (`measureMicDelay`); with headphones on it cannot, and the usual
  0.12 s is used. Saved in `oohwoo_mic_delay_v1` and written in every flight log (`micDelayMs`).
- **Voice is the singer's**, one pick for every song; `defaultSongShift` picks each song's octave. The voice
  check is shown before the first song sung on a device, once, and can be skipped ("Check my voice" later).
- **The song clock** (`audibleTimeOf`) never goes back. A phone restarted its output timestamp in the middle
  of his Two Tigers run and the song jumped 14.7 s: a timestamp that makes no sense is now ignored.
- **Are the notes right?** `node tools/check-charts-with-singer.cjs [song]` has the original singer play the
  chart. 2027-01-02, Quick play: 20 of the 22 recorded songs give 95% or more, If You're Happy 92%, The More We
  Get Together 84% (several voices at once). It checks the chart against the recording, and never makes a
  song "verified": only his listening does.
  Full songs, same day, with the easier short notes: 143 of 4,587 notes missed. All but 3 of the misses are moments
  with no single clear voice (harmony, soft or very quick); most are in the choir parts of Chan Mali Chan, Little
  Bunny and The More We Get Together. Chan Mali Chan's second and third chorus follow the first chorus by Galvin's decision.

## Sing lanes: the judge and the bird are separate (rule set 2026-12-26, Galvin)

Galvin: "Can the singing on the right pitch and time have its own feedback? Then the bird will just fly
there as visuals." Code: the `SING VIEW` block in `index.html`. Test: `node tests/sing-view.cjs`.

- **Two layers, one way only.** The judge (`updateNoteJudgements`, `gradeNote`) hears the voice and the
  chart. The Sing view shows what it thinks while the note is still sounding (`singLive`, `singHeard`,
  `updateSingLive`). The bird is handed that answer (`singLive.bird`) and flies there. **Nothing of the
  bird may go back into the score, into which readings count, or into a prompt.** `tests/sing-view.cjs`
  plays the same singer with the bird shown, hidden and stuck on the floor: every grade must match.
- **The bird never flies to the right note for a singer on the wrong one.** In tune (inside the widest
  limit that still earns a grade: 90 cents, 120 on the forgiving judge) it sits on the note's line. Out of
  tune it shows the voice's real height. No pull towards the note on this screen.
- **Feedback uses the judge's own numbers**, never a second opinion: the bar fill is the hold the judge
  counted, the grade shown mid-note is `gradeNote` on the samples so far, and the reason comes from the
  final result (`singWhy`).
- Silence: the bird hovers and lines up with the next note (see Sing flight), or glides down with
  "Hover in breaths" off. Neither can ever cost a note.
- Two screens, picked on the song screen and kept per browser (`oohwoo_sing_view_v1`): **Sing lanes**
  (default) and **Classic flight**, the screen before, unchanged. `?view=classic` or `?view=lanes` picks
  one for a visit. "Show the bird" is `oohwoo_sing_bird_v1`. Compare flights and Type are not affected.
- The reference tests keep the classic screen (`gameHarness({view})`, default `'classic'`). A test with
  its own fake page must answer `oohwoo_sing_view_v1`, or it tests Sing lanes without meaning to.
- Not touched: the microphone, the pitch reader, the overtone guard, the limits and the points.

## Sing flight: the bird's moves are a show (added 2026-12-26, Galvin's sketch)

Code: the `SING FLIGHT` block in `index.html`. Test: section 8 and 9 of `tests/sing-view.cjs`.

- The plain flight (the game loop's bird heading for `singLive.bird`) is always underneath. A move only
  adds to it: a sideways and up-and-down offset, a turn, a flip. Every move ends where it began, so it
  hands back to the plain flight without a jump.
- A move is earned by a **landed leap**: the judge has moved to a note at least a third away from the
  one before it in the chart, and the voice counts on it. A voice that is off the note earns none, and
  one that goes off mid-move ends it over a few frames. One move at a time.
- Sizes (`SING_LEAP_*`, in lanes): from 0.28 a surge, from 0.5 a loop or corkscrew, from 0.86 the
  corkscrew in Mix. Real leaps often land on notes a fifth of a second long, so a move has its own
  length and runs on over the next notes.
- **Bird moves** (`oohwoo_sing_moves_v1`, `?moves=`): mix (default, Galvin's pick 2026-12-26), loop,
  spin, plain. **Hover in breaths** (`oohwoo_sing_hover_v1`, `?hover=0` turns it off): on by default
  (Galvin picked the clip with it, 2026-12-26). It replaces the 2026-12-07 glide on Sing lanes only;
  Classic flight still glides down in silence.
- Looks only, like everything about the bird on this screen: never a grade, a point or a prompt.

## Bird "feel" physics (`followPitch` and `gameLoop` in `index.html`)

Re-tuned 2026-12-07 after Galvin's playtest ("not smooth, wonky when it rises or descends, no smooth
transition into the glide"). Causes were measured by replaying the Twinkle vocal recording through the
real game loop. The rule behind every item: **the bird's speed is never cut, reset or switched in one
frame.** Constants live near `GRAVITY`. Test: `node tests/flight-feel.cjs`.

- **Moving to a note**: critically damped spring, `BIRD_SPRING_RATE = 32` (a one-note step is 90% done
  in about 180 ms). Speeding up or turning round is limited to `BIRD_MAX_ACCEL = 40000` px/s² and speed
  to `BIRD_MAX_SPEED = 2000` px/s, so a big leap is a swoop of about 250 ms, not a dart (it used to cover
  89 px in one frame; now 33 px at most). Slowing down is left to the spring, so there is no overshoot.
- **First note after silence**: the speed limit opens over `ATTACK_EASE_SECONDS = 0.12` (starting at 15%),
  so a singer's scoop into the note shows as a small dip, not a lurch.
- **Silence (glide)**: after `MIC_GRACE_MS = 150` of no voice, any leftover climb fades out
  (`GLIDE_CLIMB_FADE_SECONDS`), gravity (`GRAVITY = 900`) fades in over `GLIDE_EASE_SECONDS = 0.35`, air
  drag levels the fall off at `GLIDE_MAX_SPEED = 260`, and the bird slows near the floor
  (`GLIDE_LANDING_RATE`). The old code froze the bird for 150 ms, then cut its speed and dropped it.
- **Which pitch readings the bird believes**: a first sound after silence, or a jump of more than 0.35 of
  the lane, is only a candidate. A clear reading (reader confidence >= `PITCH_TRUST_CONFIDENCE = 0.90`) is
  accepted at once on an attack and after `OCTAVE_JUMP_MS = 25` on a jump; an unclear one only after
  `UNSURE_CONFIRM_MS = 50`. A reading that is not accepted does not count as singing. This stops stray
  blips (measured: a 2-frame 990 Hz blip threw the bird 180 px up) and octave misreads.
- **Unclear readings (2026-12-08)**: a reading under 0.90 confidence may nudge the bird by up to
  `UNSURE_JUMP_RATIO = 0.12` of the lane (less than one note step) at once; anything further must last
  `UNSURE_CONFIRM_MS`. Measured: bursts at the noise floor (loudness 0.005) a third above the sung note
  were believed at once and flew the bird 155 px.
- **Overtone guard (2026-12-08, `guardOvertone` / `noteVoiceAnchor`)**: on Galvin's real runs a quiet voice
  was read as 3 times its pitch (19 semitones up, confidence 0.96, up to 155 ms at a time) and as half
  its pitch at note ends (up to 115 ms); the bird went floor to ceiling. A reading that sits 12, 19 or 24
  semitones (within `OVERTONE_WINDOW = 1`) above or below the note the bird already believes is read as
  that same note, for flight and for scoring. It becomes a real leap once it has lasted
  `OCTAVE_HOLD_MS = 300` (octaves) or `OVERTONE_HOLD_MS = 800` (19 / 24 semitones; no tune leaps that far).
  The believed note is remembered for `VOICE_MEMORY_MS = 600` through a gap. Two let-outs: a note believed
  for only a moment cannot hold a new reading back for longer than twice that moment (it may itself be
  the misread), and where the song itself leaps by such an interval (`chartLeapTimes`, 1 s before to 1.5 s
  after) the guard stands down. **Cost, accepted:** an octave leap the song does not ask for is followed
  300 ms late. The pitch reader itself (`analysePitchPCM`) was not changed.
- **Pull onto the note line**: full within `ASSIST_CORE_CENTS = 30`, fading to none at
  `ASSIST_FADE_CENTS = 110`, and the pull itself changes over `ASSIST_EASE_SECONDS = 0.06`
  (`softAssistRatio`). It used to switch on and off at exactly 65 cents, which made the bird jump up to
  90 px in the middle of a note. Scoring is unchanged and still uses 65 cents (`ASSIST_CENTS`).
- **Tilt and wings**: tilt follows the bird's real movement with a soft limit (`tanh`), wingbeat rate eases
  between gliding and singing. Neither flicks on a note change.
- **Combo speed-up ("fast flight")**: `updateFlightSpeed` eases in and out (`FLIGHT_EASE_RATE = 1.8`, about
  2.6 s to settle). It used to snap in over 0.55 s, which made notes at the right edge slow to a third of
  their speed and then rush.
- **Decision (Galvin, 2026-12-07): in silence the bird keeps gliding down.** It does not hold its
  height. `docs/GAMEPLAY-SPEC.md` used to say "mostly hold altitude" and was updated to match.
- Known and left alone: semitone steps (Mi-Fa, Ti-Do) take the same screen height as whole-tone steps, so
  the bird moves twice as far per cent of pitch there. Changing that would move every note on screen.
- Not verified on a phone: the game clock follows the audio clock. On this PC it is steady (under 1 ms of
  jitter); a phone with a coarse audio clock could still make notes stutter sideways.

## Version label and flight recorder (added 2026-12-07)

- **Rule: change `GAME_BUILD` in `index.html` with every change to the game** (date, then a counter for
  that day, e.g. `2026-12-07.2`). The main menu shows it as "Version ...", so Galvin can tell which
  version he is playing, and every flight log carries it.
- Every sung run records one row per frame: what the pitch reader heard (pitch, confidence, loudness,
  why it was silent), whether the bird believed it, the target, the bird's height and speed, the note
  that was due, combo and speed tier. Numbers only, never sound. Code under `// VERSION LABEL + FLIGHT
  RECORDER`; columns are `FLIGHT_LOG_COLUMNS`.
- The log closes when the player leaves the game screen (song complete, or leaving early). Opened from
  `start-game.bat`, it saves itself to `debug-logs/flight-<date>-<time>.json` (gitignored, newest 40
  kept) and the console prints `[flight-log] saved as ...`. Online there is no upload: the
  "Save flight log" button on the results screen and main menu downloads the same file.
- **When Galvin reports a feel problem, read the newest log before asking him anything:**
  `node tools/flight-report.cjs` (add a file name and two song times to list those frames).
- `tools/serve.py` only answers this computer (127.0.0.1) and refuses logs from any other website.
- **To prove a fix on a real run: `node tools/flight-replay.cjs [file]`.** It feeds the readings saved in
  a log, at the same times, through the game code as it is now, and prints recorded-versus-now (believed
  readings an octave off, big swings, bird travel, score). Replaying a log on the build that made it
  reproduces the bird within a few px, which is the check that the replay is faithful.
- Column `guard` (added 2026-12-08.1): how many semitones the overtone guard moved that reading (0 = not
  touched). `hz` is always what the reader heard, before the guard.
- Column `music` (added 2027-01-02.3): loudness of the game's own music at the microphone, 0 when none is being
  taken away. While it is above 0, `hz`, `confidence` and `rms` describe what was left after taking it away.
- Loudness matters: in the 2026-12-08 Twinkle run the voice reached the reader at about 0.03 for the first
  40 s (misreads, voice lost 30-50% of each note) and at 0.47 afterwards (clean). `flight-report` prints it.
- Tests: `node tests/flight-log.cjs`.

## Faint-voice hint (added 2026-12-08, Galvin said "Yes, add it")

- When the voice reaches the microphone too quietly, the pitch reader loses it for a third to a half of
  every note and mishears the rest. No flight rule can fix that, so the game tells the player: the
  microphone line at the bottom of the gameplay screen turns amber and reads
  "🎤 Too quiet · sing louder or closer to the mic" (`#micStatus.faint`).
- Code under `// FAINT VOICE HINT` (`updateVoiceLevel`, called every frame of `gameLoop`). Loudness is the
  reader's own measure of the voiced readings (0 to 1), averaged over about `FAINT_SMOOTH_SECONDS = 1.5`
  of singing. Shown below `FAINT_RMS = 0.05`, hidden again above `FAINT_CLEAR_RMS = 0.08`, never judged
  before `FAINT_MIN_VOICE_SECONDS = 1` of singing, forgotten after `FAINT_FORGET_MS = 4000` without a
  voice, off once the last note is over and while playing with keys or touch.
- The limits come from one PC microphone (Galvin's Twinkle run: 0.03 while misreading, 0.47 clean).
  **Not checked on a phone:** phone microphones may read quieter while still working, and the hint could
  then show when it should not. Every flight log carries `faintHintMs` (how long the hint was up) and the
  per-frame loudness, and the console logs `[mic-level] ...`, so the limits can be re-tuned from a real run.
- Replaying his runs: shown from 11.9 s to 42.9 s in Twinkle (the faint part), 1.5 s to 4.4 s in Jingle
  Bells, never in Humpty Dumpty.
- Test: `node tests/voice-level.cjs`.

## Song charts (rule set 2026-10-02)

- **Christmas practice exception (Galvin, 2026-10-10):** Galvin explicitly chose score-based
  melody practice with generated piano-style audio for the six requested Christmas carols.
  These live in the separate `carol-practice` block, generated by `tools/build-carol-practice.py`
  from `docs/carol-scores/`. They offer Melody practice / Short practice, not Full song recordings.
  See `docs/CAROL-PRACTICE.md`. The recording-based rules below still apply to the original catalogue.
  **Jingle Bells (Galvin, 2026-12-10):** "laughing all the way" uses the five-note sung tune (G G F D E),
  not the source score's six notes. The checked-in `docs/carol-scores/jinglebells.abc` carries that edit;
  never re-download over it.

- Every song's notes must come from its own recording, never typed from memory. Twinkle's approved verse
  is the embedded `twinkle-chart` JSON (owner-approved by ear) and is Twinkle's Quick play. All 22 songs
  (Twinkle's Full song included) are generated by `tools/chart-builder/` into the `// <catalogue-charts>`
  block of `index.html`.
- Never edit that generated block or `docs/catalogue-analysis/charts.json` by hand: change
  `tools/chart-builder/songs/<key>.json` (or the builder), then rebuild.
- A song is only "verified" after Galvin has listened to it. Automatic checks never set that.
- Current state, per-song table and unresolved regions: `docs/CATALOGUE-CORRECTION-REVIEW.md`
  (`docs/STEP9-CATALOGUE-REVIEW.md` is the superseded 2026-10-02 excerpt review).

Rebuild commands (repository root; needs numpy, praat-parselmouth and ffmpeg; Whisper only for the first command).
The existing `C:/AI/GPT-SoVITS-v2pro-20250604/runtime/python.exe` supplies these Python dependencies;
put its directory on PATH for ffmpeg. The default bundled Python may not include them.

```bash
python tools/chart-builder/transcribe_sections.py   # only when a song file's sections/lyrics changed (cached)
python tools/chart-builder/build_charts.py --check  # show what would change, write nothing
python tools/chart-builder/build_charts.py           # write docs/catalogue-analysis/charts.json
python tools/chart-builder/apply_to_game.py --dry-run
python tools/chart-builder/apply_to_game.py          # write the generated block into index.html
python tools/chart-builder/validate_charts.py        # must print OK
python tools/chart-builder/report.py                 # refresh the review doc + listening page
python tools/chart-builder/selfcheck.py              # every verse against its sister verses (add --lines for lyric lines)
python tools/chart-builder/probe.py <key>            # evidence for one song: lines, raw notes, pitch, dips, transcript
python tests/chart-builder.py                        # builder fixtures; then run every tests/*.cjs with node
python tests/chart-refinement.py                     # consensus, attack, anchor and protection fixtures
```

How notes and words are built (second pass plus 2026-10-10 recording refinements):

- `refine.py` measures note interiors with YIN, raw autocorrelation and Praat. At least two stable
  readers must agree, with no stable dissent, before changing a pitch. Approved and explicit
  arrangements are protected. Repeated-note boundaries move only to strong measured re-attacks.
  Contradictory transcript anchors lose their timestamps, not their words. Short releases are not padded.
  Evidence is stored under each chart's `refinement` and note `edits`; this never grants listening approval.

- `atoms.py` cuts the singer stem wherever the recording shows any sign of a new note (silence, lasting
  pitch change, loudness dip). `align_atoms()` in `build_charts.py` then decides, per section, which atoms
  start a syllable and which continue one, using the syllable count, transcript times, an even-rhythm
  preference, and soft evidence from the other verses (`sister_expectations()`: same line position, same
  syllable count, at least two other verses agreeing). It only chooses among boundaries the recording
  offers and never changes a measured pitch. Wordless and unscripted sections still use the plain note reader.
- Verse boundaries are searched up to 1.2 s after the next verse's first transcript time (`BOUNDARY_LATE`),
  because those times run early and the old search handed a verse's last note to the next verse.
- Regression anchors: Twinkle's Mandarin verse (42 words on the approved tune) and both Two Tigers Mandarin
  verses (32 words on the English tune) are asserted in `tests/chart-builder.py`.

## Full song / Quick play (rule set 2026-10-03, Galvin)

- Every song has a **Full song** chart covering every sung section of its recording — all languages,
  all repeated verses, wordless hooks decided per section — ending naturally. Full song is the default.
- **Quick play** is a separate, clearly labelled excerpt chosen from the full chart, ending with a
  deliberate fade. Never lengthen `level.end`, loop a verse, or copy one language's timings to another to
  "make" a full song.
- Numerical flags (pitch disagreements, attack offsets, unlabelled notes) are investigation leads, never
  automatic pitch replacements.
- Always report "implemented / automatically checked" separately from "listening-verified". Only
  Galvin's listening sets listening-verified.
- Corrections live in `tools/chart-builder/songs/<key>.json` (hash-bound to the audio). Never hand-edit
  `docs/catalogue-analysis/charts.json` or the generated block; edit the song file and rebuild.
- Correction kinds in a song file: `sectionOverrides` (where a verse starts/ends; `exclude` leaves a whole
  verse without notes; `foldInto` keeps pitch classes but puts a verse read in two octaves into one
  register; `tuneFrom` gives named lines the pitches of the same syllables in another verse, owner decision
  only), `measuredNoteEdits` (split / join / midi / syllable / word on a note as measured from the
  recording, before words are placed; `word` pins one syllable of the lyric to one note and the rest of
  the line follows from it, which is the normal fix for "words one note early/late"), `exclusions` (time ranges left out of the chart, e.g. backing shouts),
  `fullEnd` (Full song fades out early when the recording runs on after the last verse), `noteEdits`
  (change or delete a finished chart note by id), `review` (Galvin's listening approvals). Each needs a
  written reason with its evidence.
- Galvin's decisions, 2026-10-04: Xiao Yan Zi's Full song stops after the last scripted verse (fade
  152-155 s; the 4.5-minute unscripted coda is not charted). Chan Mali Chan's "oi oi" backing shouts are
  not charted, and its second and third chorus use the first chorus's tune on "chan mali chan". Baby Shark's three growled verses ("Let's go hunt", Mandarin daddy and grandpa) have no
  notes. If You're Happy's two unsung verses are off its lyric sheet. Twinkle's low dip after 睛 is not
  scored. The game has no shown-but-unscored note: "not scored" means the note is left out of the chart.
- In the game: `playMode` ('full' default, saved as `oohwoo_play_mode_v1`); `songPlay(key, mode)` is the
  single source of a run's notes, lyric lines, level bounds, lane window and languages. A run only
  contains its own part's notes, so nothing outside it is spawned, guided or judged.
- Only Twinkle's Quick play uses the semitone-shifted comfort backings (`audio/comfort/`, 40.6 s long).
  Every other part plays the original recording and changes key by whole octaves only.
- Quick play that starts mid-recording begins 4 s before its first note with a 0.4 s fade-in. When the
  next verse follows straight on, the music fades over the held last note and stops before that verse.
- Listening page for review: `tools/catalogue-listening.html` (generated; open via localhost).

## Chart review is Claude's job, not Galvin's (rule set 2026-10-03, Galvin)

- Galvin does not audit songs one by one. His role is normal playtesting and feedback, not authoring charts.
- Claude runs the audio-based review and repair across all 22 songs without waiting to be told where:
  verse-boundary slips, displaced lyrics, false slide notes, repeated syllables, missing transcript
  sections. Evidence: the recordings, the corrected lyric references, independent measurements, and
  repeated musical phrases (`tools/chart-builder/selfcheck.py` compares every verse with its sister verses).
- Do not assume repeated verses are identical, and do not force the recording to match the lyric sheet.
- Complete every correction the evidence supports. Bring Galvin only specific unresolved passages, each
  with timestamp, issue and a recommended choice.
- "Not listening-verified" stays as the honest status; it never blocks further analysis or fixes.

## Song licensing (rule set 2026-10-03, Galvin)

- New songs must be public-domain compositions (carols, folk, traditional) recorded by Galvin's
  own voice + Suno. No pop/modern songs without a paid licence.
- Candidate list, avoid list, and compositions to check in the current catalogue: `docs/SONG-LICENSING.md`.

## Full screen (added 2026-10-03)

- Round button, top-right of every screen except gameplay (`#btnFullscreen`, code under `// FULL SCREEN`
  in `index.html`). It is hidden when the game was opened from a home-screen icon (already full screen).
- Android phones and iPads: the button uses the browser's Fullscreen API and asks to lock rotation to
  portrait. Leaving is the same button or the phone's back gesture.
- iPhone: Apple gives web pages no full-screen button, so the button shows "Add to Home Screen" steps.
  `manifest.webmanifest`, the `apple-mobile-web-app-*` tags and `assets/icons/` make the home-screen icon
  open the game without browser bars (also works on Android via the browser menu).
- In-app browsers (Instagram, TikTok, Facebook) and refused requests show an "open in browser" message
  instead of failing silently. Every attempt logs a `[fullscreen] ...` line to the browser console.
- `resizeGame()` fits the 390×844 game inside the safe area (`fitGame` + `safeInsets`, measured from the
  hidden `#safeProbe`), so a notch, status bar or home bar never covers the HUD.
- Test: `node tests/fullscreen.cjs`.

## Keep screen awake (added 2026-10-03)

- While the gameplay screen is showing, the game holds a screen wake lock (`updateScreenAwake`, code under
  `// KEEP SCREEN AWAKE` in `index.html`) so the phone does not dim or lock mid-song. It is released on
  every other screen, and asked for again when the player returns to the page.
- Needs Chrome on Android, or iPhone/iPad on iOS 16.4+ (from the home-screen icon: iOS 18.4+). Older
  phones and battery-saver mode ignore it; the console logs `[awake] ...` either way.
- Test: `node tests/screen-awake.cjs`.

## Screens

1. **Main menu** — song select + live pitch tester + "Check my voice" button
2. **Voice check** — three beeps (mic delay), then three notes to sing back
3. **Gameplay HUD** — Sing lanes (bars, voice line, grades, small bird) by default, or Classic flight (bird, coins); score, mic indicator dot
4. **Game over** — score + retry
5. **Song complete** — victory screen

## Mic indicator

- Grey = mic off
- Yellow = mic ready, waiting for sound
- Green = actively detecting pitch

## Team

- **Galvin** (`gosu`/`gosubay`) — owner, non-technical, directs via AI agents
- **Chong-U Lim** — technical contributor

Always include a plain-language summary of changes alongside technical detail.

## Commit style

Conventional Commits: `feat(game): short title` with a description of what actually changed.
