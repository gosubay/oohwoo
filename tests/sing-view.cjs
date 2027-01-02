// Sing lanes (2026-12-26): the judge hears the voice and shows its own feedback; the bird is only
// told what the judge heard. Run with node tests/sing-view.cjs.
// A made-up singer is fed through the game's real voice sampler, judge and game loop. No microphone,
// browser sound path or loudspeaker is involved: see tools/mic-bench for those.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');

// One whole verse of Twinkle by a singer described as (note index, seconds into the song) => MIDI or null,
// where 0 is "exactly the note". Returns every note's grade and what the bird did.
function play({view = 'lanes', singer, bird = 'normal', scoring = 'strict', showBird = true, moves = 'mix', hover = false}) {
  const {run, element} = gameHarness({view});
  run(`
    let wall = 0, inputMidi = null;
    getBackingTrackTime = () => wall / 1000;
    performance = {now: () => wall};
    drawBackground = drawHitZone = drawCoinLyrics = () => {};
    var coinsDrawn = 0, birdsDrawn = 0;
    drawCoin = () => { coinsDrawn++; }; drawBird = () => { birdsDrawn++; };
    detectPitch = () => {
      const frequency = inputMidi === null ? -1 : hzOf(inputMidi);
      pitchReading = {...pitchReading, audioTime: wall / 1000, frequency, voiced: frequency > 0, confidence: .99, rms: .12};
      return frequency;
    };
    const singer = ${singer};
    function playVerse() {
      currentSong = 'twinkle'; songPreferences.twinkle = 0;
      micReady = micEnabled = true; keyRatio = -1;
      scoringSelect.value = ${JSON.stringify(scoring)};
      singBird = ${showBird}; singMoves = ${JSON.stringify(moves)}; singHover = ${hover};
      wall = Math.round(songPlay('twinkle').level.start * 1000);
      startGame('twinkle');
      voiceTimer = 1; // the test drives sampleVoice, as a live input stream would
      const end = (noteJudgements.at(-1).end + .4) * 1000, seen = [], texts = new Set(), lineups = [], drops = [];
      let frame = wall;
      for (wall += 12; wall <= end; wall += 12) {
        const t = wall / 1000;
        const i = noteJudgements.findIndex(entry => t >= entry.note.t && t < entry.end);
        const offset = i < 0 ? null : singer(i, t - noteJudgements[i].note.t, noteJudgements[i].end - noteJudgements[i].note.t);
        inputMidi = offset === null ? null : singTargetMidi(noteJudgements[i]) + offset;
        sampleVoice(t, 0);
        for (const shown of judgementFeedback) texts.add(shown.text);
        if (${JSON.stringify(bird)} === 'broken') { birdY = PLAY_BOT; birdVY = 0; } // a bird that never gets off the floor
        if (wall - frame >= 16) {
          frame = wall;
          if (state === 'playing') gameLoop(wall);
          if (${JSON.stringify(bird)} === 'broken') { birdY = PLAY_BOT; birdVY = 0; }
          // Just before a note that follows a breath: how far is the bird from that note's line?
          const next = noteJudgements.find(entry => entry.note.t > t), before = next && noteJudgements[noteJudgements.indexOf(next) - 1];
          if (i < 0 && next && before && next.note.t - before.end > .5 && next.note.t - t < .03) {
            lineups.push(Math.abs(birdY - ratioToY(next.note.ratio))); drops.push(birdY);
          }
          if (i >= 0 && singLive) {
            const entry = noteJudgements[i], into = (t - entry.note.t) / (entry.end - entry.note.t);
            // Late in the note: after a breath the bird needs about a third of a second to climb back from its glide.
            if (into > .78 && into < .97) seen.push({i, noteY: ratioToY(entry.note.ratio), birdY, inTune: singLive.inTune,
              cents: singLive.cents, target: singLive.bird, noteRatio: entry.note.ratio, held: entry.sing?.held ?? 0,
              live: entry.sing?.grade?.name ?? null});
          }
        }
      }
      if (state === 'playing') songComplete();
      return JSON.stringify({grades: noteJudgements.map(entry => entry.result.name), score, bestCombo, counts: judgementCounts,
        why: noteJudgements.map(entry => entry.sing?.why ?? null), held: noteJudgements.map(entry => entry.sing?.held ?? 0),
        lengths: noteJudgements.map(entry => entry.end - entry.note.t), scoringMode, seen, coinsDrawn, birdsDrawn,
        moved: singFlight?.counts ?? null, lineups, floor: PLAY_BOT - BIRD_R, drops,
        texts: [...texts], limit: singLive?.limit ?? null,
        coverage: noteJudgements.map(entry => entry.samples.reduce((sum, s) => sum + (s.error !== null && s.error <= (singLive?.limit ?? 90) + 1e-7
          ? Math.max(0, Math.min(s.b, entry.end) - Math.max(s.a, entry.note.t)) : 0), 0))});
    }
  `);
  const out = JSON.parse(run('playVerse()'));
  out.report = element('performanceReport').innerHTML;
  return out;
}

// A patchy singer: in tune, a little off, far off, late, short and silent notes all mixed up.
const patchy = `(i, into, length) => {
  const kind = i % 7;
  if (kind === 0) return into < .03 ? null : 0;                      // on the note
  if (kind === 1) return into < .03 ? null : .3;                     // 30 cents sharp
  if (kind === 2) return into < .03 ? null : -.8;                    // 80 cents flat
  if (kind === 3) return into < .03 ? null : -2;                     // two semitones flat
  if (kind === 4) return into < .32 ? null : 0;                      // comes in late
  if (kind === 5) return into > .03 && into < length * .3 ? 0 : null; // lets go early
  return null;                                                       // does not sing it
}`;

// 1. The bird cannot change the score. Same voice four ways: bird shown, bird hidden, a bird stuck on
//    the floor, and the classic screen. Every note must get the same grade.
const withBird = play({singer: patchy});
const noBird = play({singer: patchy, showBird: false});
const broken = play({singer: patchy, bird: 'broken'});
const classic = play({singer: patchy, view: 'classic'});
assert.equal(withBird.grades.length, 42);
for (const [name, other] of [['bird hidden', noBird], ['bird stuck on the floor', broken], ['classic screen', classic]]) {
  assert.deepEqual(other.grades, withBird.grades, `${name}: same grade for every note`);
  assert.equal(other.score, withBird.score, `${name}: same score`);
  assert.equal(other.bestCombo, withBird.bestCombo, `${name}: same best combo`);
}
assert.ok(new Set(withBird.grades).size >= 3, 'the patchy singer earns a mix of grades: ' + [...new Set(withBird.grades)]);
assert.ok(withBird.birdsDrawn > 0 && noBird.birdsDrawn === 0, 'the bird is drawn only when asked for');
assert.equal(withBird.coinsDrawn, 0, 'Sing lanes draws no coins');
assert.ok(classic.coinsDrawn > 0, 'the classic screen still draws its coins');

// 2. What the bar showed while the note was sounding is what the judge counted.
withBird.held.forEach((held, i) => assert.ok(Math.abs(held - withBird.coverage[i]) < 1e-6, `note ${i}: bar fill equals judged hold`));

// 3. Each grade says why.
withBird.grades.forEach((grade, i) => {
  const why = withBird.why[i], kind = i % 7;
  if (grade === 'Perfect') return assert.equal(why, '', `note ${i}: Perfect needs no reason`);
  assert.ok(why, `note ${i}: ${grade} has a reason`);
  if (kind === 3) assert.equal(why, 'too low', `note ${i}`);
  if (kind === 2) assert.match(why, /low/, `note ${i}`);
  if (kind === 4) assert.match(why, /late|hold longer|too short/, `note ${i}`);
  if (kind === 5) assert.match(why, /too short|hold longer|late/, `note ${i} ${why}`);
  if (kind === 6) assert.equal(why, 'no voice', `note ${i}`);
});
assert.ok(withBird.texts.some(text => /Miss · too low/.test(text)), 'the reason is shown with the grade');
assert.match(withBird.report, /Most common slip: /, 'the results name the commonest slip');
assert.doesNotMatch(classic.report, /Most common slip/, 'the classic screen is unchanged');

// 4. In tune: the bird sits on the note's line, also when the voice is a little off but still counts.
const good = play({singer: `(i, into) => into < .03 ? null : (i % 2 ? .3 : 0)`});
assert.ok(good.grades.every(grade => grade !== 'Miss'), 'an in-tune singer misses nothing');
assert.ok(good.seen.length > 60, String(good.seen.length));
for (const s of good.seen) {
  assert.equal(s.inTune, true, `note ${s.i}: counted as in tune`);
  assert.equal(s.target, s.noteRatio, `note ${s.i}: the bird is sent to the note`);
  assert.ok(Math.abs(s.birdY - s.noteY) < 6, `note ${s.i}: the bird is on the line (${(s.birdY - s.noteY).toFixed(1)} px)`);
  assert.ok(s.held > 0 && s.live, `note ${s.i}: the bar is filling and has a grade so far`);
}

// 5. Out of tune: the bird never flies to the right note. It shows where the voice really is.
for (const [offset, side] of [[-2, 'low'], [2, 'high']]) {
  const off = play({singer: `(i, into) => into < .03 ? null : ${offset}`});
  assert.ok(off.grades.every(grade => grade === 'Miss'), `two semitones ${side}: every note is a miss`);
  assert.ok(off.why.every(why => why === 'too ' + side), `two semitones ${side}: and says so`);
  let offLine = 0;
  for (const s of off.seen) {
    assert.equal(s.inTune, false, `note ${s.i}: not counted`);
    assert.notEqual(s.target, s.noteRatio, `note ${s.i}: the bird is not sent to the note`);
    // At the very top or bottom of the lanes the bird can only press against the edge.
    if (Math.abs(s.birdY - s.noteY) > 12) { offLine++; assert.equal(s.birdY > s.noteY, side === 'low', `note ${s.i}: bird on the ${side} side`); }
  }
  assert.ok(offLine > off.seen.length * .6, `two semitones ${side}: the bird is visibly off the line (${offLine}/${off.seen.length})`);
}

// 6. Silence: the bird glides down, and that costs nothing. A singer who stops after the first half of
//    every note is graded the same whether the bird is flying or stuck on the floor.
const half = `(i, into, length) => into > .03 && into < length * .55 ? 0 : null`;
assert.deepEqual(play({singer: half, bird: 'broken'}).grades, play({singer: half}).grades);

// 7. No coins to touch on this screen, so the two coin modes use the forgiving judge here.
assert.equal(play({singer: patchy, scoring: 'coins'}).scoringMode, 'relaxed');
assert.equal(play({singer: patchy, scoring: 'hybrid'}).scoringMode, 'relaxed');
assert.equal(play({singer: patchy, scoring: 'coins', view: 'classic'}).scoringMode, 'coins');
const relaxed = play({singer: patchy, scoring: 'relaxed'});
assert.equal(relaxed.limit, 120); assert.equal(withBird.limit, 90);
assert.deepEqual(play({singer: patchy, scoring: 'relaxed', bird: 'broken'}).grades, relaxed.grades);

// 8. The bird's moves (surge, loop, corkscrew) and hovering in a breath are a show. They change no grade,
//    a leap that is not landed earns none, and Plain plays none.
const count = moved => moved.surge + moved.loop + moved.spin;
for (const moves of ['mix', 'loop', 'spin', 'plain']) for (const hover of [false, true]) {
  const run = play({singer: patchy, moves, hover});
  assert.deepEqual(run.grades, withBird.grades, `${moves}${hover ? ' + hover' : ''}: same grade for every note`);
  assert.equal(run.score, withBird.score, `${moves}${hover ? ' + hover' : ''}: same score`);
}
const loops = play({singer: `(i, into) => into < .03 ? null : 0`, moves: 'loop'});
const spins = play({singer: `(i, into) => into < .03 ? null : 0`, moves: 'spin'});
assert.ok(loops.moved.loop >= 3 && loops.moved.spin === 0, 'Loops: the three leaps of a fifth in Twinkle each get a loop ' + JSON.stringify(loops.moved));
assert.ok(spins.moved.spin >= 3 && spins.moved.loop === 0, 'Corkscrew: the same leaps get a corkscrew ' + JSON.stringify(spins.moved));
assert.equal(count(play({singer: `(i, into) => into < .03 ? null : 0`, moves: 'plain'}).moved), 0, 'Plain: no moves');
assert.equal(count(play({singer: `(i, into) => into < .03 ? null : -2`}).moved), 0, 'a voice that is off the note earns no move');
assert.deepEqual(loops.grades, play({singer: `(i, into) => into < .03 ? null : 0`, moves: 'plain'}).grades);

// 9. Hover in breaths: the bird is lined up with the next note when the breath ends, instead of on the floor.
const falls = play({singer: `(i, into) => into < .03 ? null : 0`}), hovers = play({singer: `(i, into) => into < .03 ? null : 0`, hover: true});
assert.ok(hovers.lineups.length >= 4, 'Twinkle has a breath between its lines');
assert.ok(hovers.lineups.every(px => px < 25), 'hovering: lined up before each line ' + hovers.lineups.map(px => px.toFixed(0)));
assert.ok(falls.lineups.some(px => px > 120), 'not hovering: the bird has glided well away ' + falls.lineups.map(px => px.toFixed(0)));
assert.deepEqual(hovers.grades, falls.grades);

// Bars: a short note is drawn over the room there is before the next one, never into it, and never shorter.
{
  const {run} = gameHarness({view: 'lanes'});
  const drawn = (end, next) => +run(`singBarEnd({note:{t:10},end:${end}},${next ? `{note:{t:${next}}}` : 'undefined'})`).toFixed(3);
  assert.equal(drawn(10.12, 10.5), 10.3, 'cut short by the singer: drawn up to 0.3 s');
  assert.equal(drawn(10.12, 10.25), 10.21, 'stops before the next bar');
  assert.equal(drawn(10.12, 10.13), 10.12, 'a truly quick note stays as it is');
  assert.equal(drawn(10.6, 10.62), 10.6, 'a long note stays as it is');
  assert.equal(drawn(10.12), 10.3, 'the last note');
}
console.log(`sing-view ok · patchy singer: ${JSON.stringify(withBird.counts)} · same with no bird, a stuck bird and the classic screen`);
