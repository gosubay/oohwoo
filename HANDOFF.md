# HANDOFF — OohWoo

## Silent songs on a real phone, easier short notes (2027-01-02, build 2027-01-02.5, published on Galvin's word)

- Build .5 adds easier short notes and wider short bars, both asked for by Galvin: CLAUDE.md, "Scoring".

- Pull request 7 (build .3) was merged and published on Galvin's word. His phone then showed it was not enough: a
  silent Jingle Bells hit 82 of 97 (nobody sang, he confirmed it). Cause, fix, figures and limits: CLAUDE.md, "Speaker leak".
- His three sung runs of that day (build .3): Chan Mali Chan 83 B, Little Bunny 75 C, Humpty Dumpty 81 B. His voice was
  15 to 26 times the left-over music; at most 1% of it was taken for music.
- Not yet tried on a phone. Next for Galvin: Jingle Bells silent at full volume, Chan Mali Chan again (are the bars
  easier to time?), then a soft singer on any song. Run `flight-report` on each log before changing anything.

Last updated: 2027-01-02 (SGT)

## Music from the phone's speaker no longer sings by itself (2027-01-02, build 2027-01-02.3)

- Galvin asked for this to start on 2 January so the game can be ready by 10 January. On its own branch,
  published the same day on his word (pull request 7).
- Combined the same day with `main`'s two scoring changes (builds 2027-01-02.1 and .2). Figures below are from the
  combined game. **The new scoring counts any octave, so without this fix a silent player with the speaker on
  scores 91 to 100.**
- **Found:** worse than the December notes said. "Hear my guide melody" is on by default and plays the tune
  itself over recorded songs, so the speaker sang the right notes on every song, not only on carols. The
  December bench left that tone out.
- **Built:** the game compares the microphone with the music it is playing, takes that music away, and
  ignores what is left when it is far quieter than the music. Not the browser's echo cancelling, which
  stays off. New line on the gameplay screen when the music drowns the voice. Songs, menus, judge, points
  and bird are not touched. Rules, figures and limits: CLAUDE.md, "Speaker leak".
- The December suggestion (ignore sound much quieter than the singer) was not used alone: it cannot help a
  voice quieter than the music, and by itself it does nothing when nobody sings.
- Automatically checked: 37 of the 38 `tests/*.cjs` (new: `tests/speaker-leak.cjs`; `tests/chart.cjs` needs
  the `songs/` folder, which is not in git). New bench `tools/mic-bench/leak-bench.cjs`. The same sounds
  through a real Chrome (`run.cjs`):

  | Real Chrome, made-up singer, notes hit | Before (`?leak=off`) | Now |
  | --- | --- | --- |
  | Jingle Bells, nobody sings | 97 of 97 (build .2) | 7 of 97 |
  | Twinkle, nobody sings, guide melody on | 80 of 84 | 2 of 84 |
  | Row Your Boat, nobody sings, guide melody on | 90 of 100 (build .2) | 11 of 100 |
  | Twinkle, low voice, music as loud | 74 of 84 (build .2) | 84 of 84 (headphones: 84) |

  "Build .2" marks a figure measured before the second combining, so before any octave counted.
  Three silent runs hit 34, 47 and 54 notes because the test file had started too early: the music "arrived" 2 ms
  after it was played, which no real device does. Started early on purpose, it fails the same way every time.
  `leak-bench.cjs --wav` now leaves more room and `run.cjs` prints a warning when it happens: repeat that run.
  Before combining, 24 of the 28 songs were compared in the simulation (not run: Rain Rain, Wheels On The Bus,
  Old McDonald, 5 Little Monkeys): headphone scores identical with and without the fix on every one. After combining,
  the three bench songs were run again: same result.
- **Every singer above is made by a computer.** Nobody has sung into this build, and it has not run on a phone.
- **Next for Galvin:** on a phone, no headphones: (1) Jingle Bells, Melody practice, singing nothing;
  (2) Jingle Bells, singing; (3) Twinkle, Full song, singing, volume half; (4) Twinkle again, volume full;
  (5) Twinkle with headphones. After each: "Save flight log", and send the files.
- **Next for the agent:** run `node tools/flight-report.cjs <file>` on each log and say what was not heard, and
  why, before changing anything. The "speaker leak" lines come first: was it on, how late, how loud.

## Galvin picked Mix with hover (2026-12-26, build 2026-12-26.3)

- Galvin, after watching the four clips: "Ok I like mix we can implement, now it feels smooth and
  satisfying." The clip he means is D, "Mix + hover". So **Bird moves is Mix and Hover in breaths is on,
  both by default.** Hover replaces his 2026-12-07 glide decision on Sing lanes only; Classic flight
  still glides down in silence. Both switches stay on the song screen.
- Same branch, not live. Automatically checked: 35 of the 36 `tests/*.cjs`. Not checked with a real
  voice or on a phone.
- His open question, answered in chat: the bird shows only what the game heard. A note sung right but
  not heard gives no move and "Miss · no voice", so whether it feels good rests on the hearing, which
  nobody has yet confirmed with a real microphone (see 2026-12-22 below).

## Bird moves on a landed leap, and hovering in a breath (2026-12-26, build 2026-12-26.2)

- Galvin, 2026-12-26: "it's an awkward jump to go from low to high in a short span of time", then a
  sketch of two ideas: green, "doing loops like Sonic", and red, "spinning like a top". "Which is better
  or mix both effects?" Not decided: both are built with a switch so he can compare.
- Same branch, `claude/practical-edison-wsxc7y`, not live. Sing lanes only. Rules in CLAUDE.md, "Sing
  flight".
- Song screen, **Bird moves**: Mix (default), Loops, Corkscrew, Plain. A third to a fourth is a short
  surge forward; a fifth or more is a loop (Loops, Mix) or a corkscrew (Corkscrew); in Mix only about
  an octave gets the corkscrew. A move plays only when the leap is landed in tune, and folds away at
  once if the voice leaves the note.
- Song screen, **Hover in breaths**, off by default: in a breath the bird sinks slowly instead of
  gliding to the floor, and lines up with the next note in the last half second. **This reverses
  Galvin's 2026-12-07 decision (the bird keeps gliding down in silence), so it stays off until he says.**
  It removes most of the long climbs, which were the awkward jumps.
- Automatically checked: 35 of the 36 `tests/*.cjs` (`tests/chart.cjs` needs `songs/`); every setting
  of Bird moves, with and without hover, gives the same grades as before. Recorded in a real Chromium
  with a made-up singer on Row Your Boat (Quick play) and looked at frame by frame: the loop reads
  clearly; the corkscrew is a flat painting turning edge on, so it reads less clearly.
- **Not checked with a real voice or on a phone, and how it feels is Galvin's call.**
- If he keeps the corkscrew, it wants a front view and a back view of the koel to look like a real turn.

## Sing lanes: the judge has its own feedback, the bird only follows (2026-12-26, build 2026-12-26.1)

- Galvin, 2026-12-26: "Should we make the singing work first then fit the bird in later?", then "Can the
  singing on the right pitch and time have its own feedback? Then the bird will just fly there as
  visuals", then "Can u build it then".
- **On branch `claude/practical-edison-wsxc7y`, not on `main`, so not live.** Nothing is published until
  the branch is merged into `main`.
- Built: a new gameplay screen, **Sing lanes**, the default; **Classic flight** (the screen before) is one
  tap away on the song screen, and so is "Show the bird". Rules in CLAUDE.md, "Sing lanes".
  - Bars, one a note, as long as the note. A bar fills while the judge is counting the hold, in the colour
    of the grade it is heading for.
  - A line traces the voice: green where it counted, red where it did not. An arrow points to the note
    when it is off.
  - Each note ends with its grade and the reason in one fixed place: "Miss · too low", "Great · a bit
    late", "Good · hold longer", "Miss · no voice".
  - The results screen adds the commonest slip ("Most common slip: too low (12 notes)").
  - The bird is small, beside the "now" line. On the note it sits on the note's line. Off the note it
    shows where the voice really is. In silence it glides down, and that costs nothing.
- The judge itself is **not changed**: same limits, same grades, same points as before. So a run scores
  the same on both screens.
- Automatically checked: 35 of the 36 `tests/*.cjs` (new: `tests/sing-view.cjs`; `tests/chart.cjs` needs the
  `songs/` folder, which is not in git, and was not run in this session). In a real Chromium with a
  synthetic singer as the microphone (the mic bench's WAV, headless): Jingle Bells Short practice 46 of
  46 notes on Sing lanes and 46 of 46 on Classic flight, no page errors, echo cancelling off. Run twice:
  the grades were identical once and one note apart once (a live run is never exactly repeatable; the
  test with fixed input is exact). Screens looked at on a 390 x 844 phone size.
- **Not checked with a real microphone, with a real voice, or on a phone.** The two open problems of
  2026-12-22 are untouched: nobody has yet confirmed the echo-cancelling fix by ear, and music from
  loudspeakers still reaches the microphone.
- Known limits: after a breath the bird needs about a third of a second to climb back from its glide.
  "Use keys or touch" still works on this screen; with touch the bird is the input, as before. The two
  coin scoring modes have no coins to touch here, so they use the forgiving judge on this screen.
- **Next for Galvin:** play one carol and one normal song on Sing lanes with headphones and say whether
  the feedback matches what he hears himself sing. If it does, the bird can be made bigger and the old
  screens and scoring lab removed.

## Echo cancelling was eating the voice (2026-12-22, build 2026-12-22.1)

- Galvin, 2026-12-22: Codex could not fix it, it still does not play well; fix the original OohWoo on
  Cloudflare first, leave the Jio Kaki copy alone.
- **Root cause found and fixed.** The microphone was opened with the browser's echo cancelling on. It
  removes whatever matches the music the page plays, and in-tune singing matches it. Every fix since
  2026-12-07 (bird smoothing, overtone guard, faint hint, Codex's seven comparison flights and forgiving
  judges) worked on what was left of the voice afterwards. Now off: `MIC_ECHO_CANCELLING` in `index.html`.
- Proof, same synthetic singer through a real Chrome (new tool `tools/mic-bench/`, see CLAUDE.md):
  Jingle Bells 41 of 97 notes hit with it on, 97 of 97 on the fixed game. Galvin's real 2026-12-08 run was
  39 of 98, with the same signature: voice at full loudness cut to dead silence within 50 ms of landing on
  the note (30.9 s and 32.1 s). The "voice read at 3x its pitch" misreads also only happen with it on.
  Full tables: CLAUDE.md, "Microphone: echo cancelling stays OFF".
- Automatically checked: all 34 `tests/*.cjs`; menu shows Version 2026-12-22.1 with no console errors;
  `?echo=on` switches it back for comparison. **Not checked with a real microphone or on a phone.** No
  physical microphone was plugged into the PC on 2026-12-22 (only the Steam virtual one).
- **Not fixed, second problem of similar size on recorded songs: the music itself reaching the microphone
  from loudspeakers.** Twinkle on the bench, score out of 100: headphones 96, speakers 61 (it was 55 with
  echo cancelling on). On speakers with nobody singing, the carol piano alone hit 97 of 97 notes.
  (Done differently on 2027-01-02, see the top.) Recommended then: (1) a "Best with headphones" line on the song screen,
  (2) a loudness guard that ignores sound much quieter than the player's own singing, measured on the
  bench before and after. Neither is built.
- **Next for Galvin:** play one carol and one normal song on the live site, once with headphones, and say
  how it feels. From `start-game.bat` the run saves its own log.
- Bench runs of 2026-12-22 are in `debug-logs/flight-20261222-*.json` (not in git). Bench music plays out
  loud on the PC for the length of each song.

## Where it is published (checked 2026-12-22)

- Live: <https://oohwoo.galvingames.workers.dev/>. Pushing `main` publishes it (Cloudflare Workers
  Builds, set up by Codex on 2026-12-20, `wrangler.jsonc` + `.assetsignore` in the repo root,
  `docs/CLOUDFLARE.md`). Second copy: <https://gosubay.github.io/oohwoo/>.
- The 2026-12-07 plan (`play.oohwoo.workers.dev`, `oohwoo.pages.dev`, `oohwoo.brofighters.workers.dev`)
  is dead: none of those addresses exist. The untracked `cloudflare/` folder holds that old plan's
  scripts and is not used by anything. Left in place, not deleted.
- This folder was 12 commits behind GitHub at the start of the 2026-12-22 session (Codex's work of
  2026-12-20: Compare flights A / B1-B3 / C1-C2 / D, `docs/VOICE-PILOT.md`). **Always `git pull` first.**
- `AGENTS.md` (what Codex reads) is a stale short copy of CLAUDE.md and has none of the rules.

## Faint-voice hint (2026-12-08, build 2026-12-08.2)

- Galvin approved it ("Yes, add it"). When his voice is too faint for the reader, the microphone line on
  the gameplay screen turns amber: "Too quiet · sing louder or closer to the mic". Details and limits in
  CLAUDE.md, "Faint-voice hint". Test `node tests/voice-level.cjs`.
- Automatically checked: tests, replay of his three runs, and seen on screen in a browser with a simulated
  faint voice. **Not yet seen by Galvin; limits not checked on a phone.**
- He also played Jingle Bells (Melody practice) on 2026-12-08.1 before this build:
  `debug-logs/flight-20261208-002746.json`, score 26.1, 59 of 98 notes missed. The overtone guard worked
  (62 readings corrected) and the bird moved smoothly, but his voice was only heard for 49% of the time a
  note was due (reader: unclear 25%, silent 26%). Not investigated yet: fast song, short notes.

## Overtone guard after Galvin's first real-mic runs (2026-12-08, build 2026-12-08.1)

- Galvin played Twinkle and Humpty Dumpty (Full song) on build 2026-12-07.2 and said it was still very
  unstable. His two logs: `debug-logs/flight-20261208-000122.json` and `...-000302.json` (not in git).
- Found: his voice an octave below the chart, read as 3x its pitch or half its pitch for up to 155 ms at
  a time, with high confidence, mostly while the voice was faint (first 40 s of Twinkle: loudness 0.03
  against 0.47 later). The bird flew floor to ceiling. Not music leaking in: the wrong readings follow
  his own pitch (432-454 Hz for 143-151 Hz sung).
- Fixed in the game loop, not in the pitch reader: overtone guard plus a wait for unclear readings
  (details in CLAUDE.md, "Bird feel physics"). New tool `node tools/flight-replay.cjs` replays a log
  through the current code.
- Replaying his runs on the new build: believed readings an octave or more off the note 214 -> 46 in
  Twinkle (the 46 are his first note, sung before the game had found his octave: not a misread) and
  10 -> 0 in Humpty; bird travel 14,176 -> 12,001 px and 18,206 -> 17,828 px; Misses 17 -> 13 and 29 -> 26.
- Automatically checked (all `tests/*.cjs`, replay of both runs, a simulated overtone in a real browser).
  **Not yet played by Galvin on 2026-12-08.1.**
- Not fixed, by nature: when the voice is that faint the reader loses it for 30-50% of each note, so the
  bird still sags. Singing closer to the mic fixes it. Offered, not built: an on-screen "sing louder /
  move closer" hint when the voice is faint.
- Left alone: his first Twinkle note sat on the floor because the game only switches to the singer's
  octave once a note is within 65 cents (he started 100 cents flat).

## Version label + flight recorder (2026-12-07)

- Galvin played locally after the smoothing fix and reported "very unstable". It could not be told which
  version he had played (the old launcher let the browser reuse a saved copy) or what his microphone run
  looked like. Both gaps are now closed; the instability itself is **not diagnosed yet**.
- Main menu shows "Version 2026-12-07.2" (`GAME_BUILD`, bump it with every game change).
- `start-game.bat` now runs `tools/serve.py`: no stale copies, and every run saves itself to
  `debug-logs/`. Read it with `node tools/flight-report.cjs`. Online: "Save flight log" downloads it.
- Checked: all `tests/*.cjs` pass (new `flight-log.cjs`); a real-browser run with a simulated singer
  saved its log and the report read it back; the server refuses logs from other websites.
- **Next: Galvin plays one song from `start-game.bat` (menu must say Version 2026-12-07.2), then read the
  newest log and fix what it shows.** Nothing has been tested with a real microphone or a phone.

## Bird movement smoothing (2026-12-07)

- Galvin's playtest feedback: movement not smooth, wonky on note changes, no smooth transition into the
  glide. Diagnosed by replaying the Twinkle vocal stem through the real game loop (script was a scratch
  file, not in the repo; `tests/flight-feel.cjs` keeps the findings as a regression test).
- Fixed in `index.html` (details and constants: CLAUDE.md "Bird feel physics"): speed and acceleration
  limits on the bird, soft start after silence, glide that fades in / levels off / lands softly, stray
  blips and octave misreads no longer believed, note-line pull that fades instead of switching at 65
  cents, softer tilt and wingbeat, combo speed-up eased over about 2.6 s.
- Measured on the same recording, before -> after: biggest single-frame move 89 -> 33 px; biggest
  acceleration 190,000 -> 40,000 px/s²; the 180 px blip spike at 0:14 is gone; drops during the four
  rests 66-133 px -> 25-82 px.
- Automatically checked: all 19 `tests/*.cjs` pass (three had their timing windows re-tuned, with dated
  comments); real-browser run with a simulated singer, no console errors. **Not checked by ear or by
  hand: Galvin has not played it yet, and nothing was tested on a phone.**
- Scoring was not touched. Galvin decided on 2026-12-07 that the bird keeps gliding down in silence
  (not hold its height); CLAUDE.md and `docs/GAMEPLAY-SPEC.md` now both say so.

## Latest recording rebuild (2026-10-10)

- Rebuilt and applied all 22 songs (4,587 notes). Added conservative three-reader pitch consensus,
  measured repeated-note boundary repair, and monotonic transcript anchor cleanup in `refine.py`.
- 21 pitch corrections, 32 attack corrections, four contradictory transcript anchors removed.
  Removed artificial 160 ms release padding; 328 release endpoints changed including attack repairs.
- Approved Twinkle playable notes and prior arrangement/exclusion choices remain unchanged.
- Asset/chart validation, 69 builder fixtures, new refinement tests, and 15 game test files passed,
  including all 44 Full/Quick simulations. This is not blanket listening verification.
- See `docs/catalogue-redo-2026-10-10/README.md` and regenerated correction review for exact counts
  and remaining ambiguous vocals. Listening tools are optional, not an owner approval assignment.
- Unrelated local changes (including song-category UI work) were preserved. No commit or deployment.

## Where things stand

- Galvin's rule (CLAUDE.md, "Chart review is Claude's job"): he does not audit songs one by one. Claude
  runs the audio-based review and repair across all 22 songs and brings him only specific unresolved
  passages. "Not listening-verified" is an honest status, not a blocker.
- **Second pass done 2026-10-03**: the note-and-word builder was rebuilt around the root causes found
  (not per-song patches). All 22 songs regenerated: 5,028 notes (was 4,613). Notes that held several
  syllables fell from 275 to 42; verse-boundary slips fixed in 14 songs; Two Tigers and
  Twinkle now come out right with no hand corrections.
- Root causes fixed: (1) a verse's last note was handed to the next verse (transcript times run early);
  (2) the note reader treated real short notes as slides and merged repeated syllables on one pitch, before
  it knew the words; (3) words were placed from transcript times alone, which are often a syllable off.
- **Listening-verified: Twinkle only** (Galvin, listening page, 2026-10-03; its Mandarin verse is unchanged
  by the second pass apart from one note starting 0.1 s later). Everything else is `owner-listening-pending`.
- The game (Full song / Quick play, full screen, keep-awake) was committed and pushed by another session
  as `651e2fc`, with the first-pass charts. The second-pass charts are in `index.html`'s generated block.
- Automatic checks, all passing: `validate_charts.py` OK; `build_charts.py --check` no differences;
  `python tests/chart-builder.py` 67 fixtures; all `tests/*.cjs`.
- Listening page <http://localhost:8080/tools/catalogue-listening.html> now plays **Singer + music** by
  default (it used to play the game's music-only track, which is why Galvin heard no singer).

## Decided by Galvin on 2026-10-04 and implemented (not listening-verified)

- **Xiao Yan Zi**: Full song now ends at 2:35 (fade 2:32-2:35) after the last scripted verse; the long
  unscripted coda is not charted (186 notes, was 428).
- **Chan Mali Chan**: the twelve "oi oi" backing shouts are left out of the chart and the lyric lines. The
  first chorus (0:27-0:45) now has every "chan ma-li chan" word on its own note.
- **Baby Shark**: "Let's go hunt" (0:54-1:03) and the Mandarin daddy / grandpa verses (1:28-1:36,
  1:47-1:59) have no notes; the music keeps playing (226 notes, was 298).
- **If You're Happy**: the two verses that are not sung were removed from its lyric sheet in the song file
  (`lyrics_raw.txt`, the original Suno sheet, is unchanged because every song file is hash-bound to it).
- **Twinkle**: the low dip after 睛 (1:09) is left out of the chart. Galvin chose "show but don't score";
  the game has no such note type, so it is simply not charted.
- **Chan Mali Chan choruses 2 and 3 (1:05, 1:50)**: Galvin chose "use chorus 1's tune". The "chan mali
  chan" lines there take the first chorus's pitches (Mandarin chorus one semitone up); note times are
  their own (`tuneFrom` in the song file).
- Galvin also confirmed: Twinkle's dip stays removed, and Claude should work through the remaining
  flagged lines song by song, fixing what the evidence supports.
- Catalogue total after these changes: 4,668 notes. 69 builder fixtures and every `tests/*.cjs` pass.

## Song-by-song word placement pass, 2026-10-04 (implemented, not listening-verified)

Each song's lines were laid side by side across its verses and checked against the recording. Where a
word sat one note early or late it was pinned to its note in the song file (`word` edits, each with its
evidence). No pitch was changed in this pass.

- No edits needed: London Bridge, Head Shoulders, Baa Baa, Rasa Sayang (differences are real variations).
- Fixed: Itsy Bitsy, Finger Family, More We Get Together, Humpty Dumpty, Little Bunny, Mary Had a Little
  Lamb, Wheels on the Bus, Pull the Radish (Ba Luo Bo), If You're Happy, Rain Rain Go Away, Five Little
  Monkeys, Old MacDonald.
- Pull the Radish: the two shouted "Hey!" between the Mandarin and English halves (1:26, 1:29) are left
  out of the chart (same reasoning as Chan Mali Chan's "oi oi").
- Not touched: Baby Shark (English is fine; Mandarin words are approximate, see below).
- Catalogue total now 4,586 notes. 69 builder fixtures and every `tests/*.cjs` pass.

## Unresolved passages for Galvin (each with a recommendation)

1. **Baby Shark Mandarin (1:11-2:08)**: the transcriber cannot hear the words, so the words shown in the
   remaining Mandarin verses are approximate. Recommend accepting for now.
2. **Two Tigers, 1:35**: the first 奇 of verse 4 is sung sharp while sliding up; charted as A3 like the
   other three. Recommend keeping.
3. **Rain Rain Go Away, Mandarin verses 5 and 6 (2:29-2:34, 2:42-2:48)**: a second voice sings along in
   the first two lines and the pitch reader cannot follow the lead (it reads notes as low as C3). Words
   are on the right notes; pitches there are unreliable. Recommend giving those lines the tune of Mandarin
   verse 1 (`tuneFrom`, as done for Chan Mali Chan). Needs Galvin's yes because it replaces measured pitch.
4. **If You're Happy, verse 3 in both languages (0:39-0:51, 1:31-1:44)**: the shouted "Hoo-ray!" / 真棒
   after each line is charted as notes with jumpy pitches (it is a shout). Recommend leaving the shouts
   out of the chart, like the Baby Shark growl and the "oi oi" shouts.

## Still imperfect, no decision needed (leads, not blockers)

- `python tools/chart-builder/selfcheck.py --lines` lists about 200 lyric lines where one or two syllables
  sit on a pitch no other verse uses there. Many are the singer really varying the tune or a short note
  read a semitone off; none is corrected automatically (pitch flags are leads, never replacements).
- Wordless "ooh / da da" hooks at the start of More We Get Together (0:00-0:12, 0:43-0:49) and Little Bunny
  (0:46-0:55) are charted as wordless notes inside the verse that follows them.
- Mary Had a Little Lamb is sung fast with a tune that differs from the standard one; words may sit one
  note off inside a line.

## Waiting on Galvin

- Normal playtesting feedback, and the four passages above (1 and 2 have a default if he says nothing;
  3 and 4 stay as they are until he answers).
- Still open from before: keep/retire the scoring lab; live singing review of Steps 6 and 7.

## How it is built (2026-10-03 pipeline)

- `tools/chart-builder/songs/<key>.json` — the correction layer per song: recording hashes, language
  blocks and reference verses, section overrides, Quick play choice, note edits, review status. The
  builder refuses a file whose hashes no longer match the audio.
- `transcribe_sections.py` (Whisper, language-forced, cached) -> `build_charts.py` (atoms from `atoms.py`,
  lyric-aware notes, sister-verse evidence, independent pitch check, sections, both modes) -> `apply_to_game.py` (generated
  block) -> `validate_charts.py` -> `report.py` (review doc + listening page). Commands are in `CLAUDE.md`.
- To record Galvin's approval: set `review.sections.<id>` or `review.song` to
  `owner-listening-approved` in the song file, rebuild, apply.
- `.gitignore` changed from `songs/` to `/songs/` so the correction files in `tools/chart-builder/songs/`
  are no longer ignored (the root `songs/` source MP3s still are). The builder and validator check those
  source MP3 hashes, so a fresh clone without the root `songs/` folder cannot rebuild until that is relaxed.
- Old builder kept for reference: `tools/chart-builder/legacy/build_charts_2026-10-02.py`; old charts:
  `docs/catalogue-analysis/charts-2026-10-02-excerpts.json`.
- Tests default to Quick play (`tests/game-harness.cjs`, `mode` option) so the Twinkle reference tests
  keep testing the approved 42-note verse; `catalogue.cjs` and `play-modes.cjs` cover both modes.

## Earlier state (2026-10-02 and before)

- Gameplay rebuild steps 1–7 are committed (`41eed79`). Stage gates and approvals live in
  `docs/IMPLEMENTATION-HANDOVER.md` and `docs/TASK-BRIEFS.md` — read those before changing gameplay.
- Twinkle has an owner-approved chart built from its recording (Step 3).
- **The other 21 songs were re-charted from their recordings on 2026-10-02** and are in the game as
  drafts. Full write-up, per-song table, weak spots and the listening procedure:
  `docs/STEP9-CATALOGUE-REVIEW.md`.

## Waiting on Galvin (2026-10-02 list, superseded by the list above)

1. Listen to each of the 21 songs with "Hear my guide melody" ticked and say "good" or what is off
   (procedure in `docs/STEP9-CATALOGUE-REVIEW.md`). No song is verified until he says so.
2. Decide: keep excerpts (about 15–45 s of singing each) or go to full-length songs.
3. Decide what to do with the nine songs whose melody is wider than one octave (may be hard to sing).
4. Still open from before: live singing review of Steps 6 and 7.

## What was done on 2026-10-02 (this session)

- Audit: old hand-typed charts matched the singer on only 0–28% of notes; cause was generic
  melodies on a metronome beat with only the first note aligned.
- Built `tools/chart-builder/` (vocal track -> notes -> lyrics -> chart). Run on Twinkle it
  reproduces the approved chart: 42/42 notes and lyrics, starts within 0.21 s.
- Generated 21 charts (1,371 notes) into the `// <catalogue-charts>` block of `ooh-woo-game.html`;
  deleted the old note lists and the `SONG_TONICS` key table.
- Game: each song now draws its own pitch range on screen (`laneWindow`); Do-Re-Mi names repeat per
  octave; song cards read "Charted from recording · Listening review pending".
- Audit after the change: 91–100% of notes on sung pitch per song. All tests in `tests/` pass.
- Rule recorded in `CLAUDE.md`: charts come from recordings, never typed from memory; the generated
  block is never hand-edited.

## Departures from the written plan (Galvin's instruction)

Step 9 says full Twinkle first, small agreed batches, and Step 8 review beforehand. Galvin asked for
all songs at once, so all 21 were drafted in one pass. Approval is still per song.

## How to re-run

See "Re-running" in `docs/STEP9-CATALOGUE-REVIEW.md`. Needs numpy, ffmpeg and faster-whisper (all
installed on this PC; Whisper large-v3 is cached locally and uses the GPU).

## Not committed on purpose

Pre-existing untracked files from earlier sessions (`batch_transcribe.py`, `transcribe_song.py`,
`separate_vocals.py`, `lyrics_raw.txt`, `transcriptions/`, `tools/catalogue-review.html`) and the
modified `docs/step4-synthetic.json`. The earlier handover says to preserve them, not bulk-stage.

## Jingle Bells low score: investigation in progress (2026-12-08, no game code changed)

Run: `debug-logs/flight-20261208-002746.json` (Melody practice, build 2026-12-08.1, score 26.1, 59 of 98 Miss).
Findings so far, from the log replayed note by note (no game code changed, nothing committed):

- No clock offset. Voice starts a median 8 ms before the chart note (Twinkle -42 ms, Humpty +49 ms).
- About 20 Misses: no voice reached the reader at all (2.6-4.1 s, 28.7-29.6 s, 31.1-33.5 s, 37.4-38.3 s, 38.9 s).
- About 15 Misses: sung 1 to 4 semitones off (mostly 9.2-14.3 s). At 8.9-10.4 s he sang G G F D E; the chart
  has six notes G A G F D E. Checked: the chart follows its score exactly (`docs/carol-scores/jinglebells.abc`,
  bar `G3 e | fe dB | c4`, an instrumental setting with a pickup and a neighbour note). The commonly sung
  tune is five notes (`G3 z | ee dB | c4`), which is what he sang.
  **Changed 2026-12-10 (Galvin: "Yes, change it"), build 2026-12-10.1:** the .abc now has the five-note
  version, rebuilt with `python tools/build-carol-practice.py` (98 -> 97 notes, Short practice 47 -> 46; the
  other five carols byte-identical). All `tests/*.cjs` pass; in the browser the menu shows Version
  2026-12-10.1 and both parts carry 9.2:67 9.5:67 9.8:65 10.1:62 10.4:64. Not heard by anyone yet.
  Replaying his old run on the new chart only moves 26.1 -> 26.4, because he was following the old piano
  (he started the phrase on its pickup note at 8.9 s); a fresh run is the real test.
- The rest: in tune, but notes are 0.3 s long, he sings them short (about 150 ms) and up to 100 ms early or
  late, so too little of the note window is covered (strict grading needs 35% for Good).
- PROVEN 2026-12-22 (see top section; echo cancelling is now off). Was: the microphone is opened with `echoCancellation: true` (`initMic`). The
  browser may be muting his voice when he sings the same notes the speakers play. Pattern at 31-33 s: "Jin-"
  heard, "-gle bells" silent, twice. It could also explain the faint first 40 s of the Twinkle run.
  Test: one run with headphones, or a build with echo cancellation off, then compare loudness in the log.
  Asked Galvin (2026-12-08) for one Jingle Bells run on the PC with headphones; test runs belong on the PC
  because only `start-game.bat` saves the flight log by itself.
- Scratch analysers (may be gone): `notes.cjs`, `trace.cjs`, `onset.cjs` in the session scratchpad.
