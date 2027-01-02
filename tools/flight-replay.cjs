// Replay a saved flight log through the game code that is in index.html right now.
// The log holds what the pitch reader heard on every frame of a real run; this feeds exactly
// those readings, at the same times, into the real game loop and compares what the bird did
// then (as recorded) with what it does now. Use it to prove a fix on a real run.
//   node tools/flight-replay.cjs                  newest log in debug-logs/
//   node tools/flight-replay.cjs <file> [out.json]  one file; optionally save the replayed log
const fs = require('node:fs'), path = require('node:path');
const { gameHarness } = require('../tests/game-harness.cjs');

function replayFlightLog(log) {
  const { run, sandbox } = gameHarness({ mode: /quick/i.test(log.part) ? 'quick' : 'full', view: log.view === 'lanes' ? 'lanes' : 'classic' });
  const C = Object.fromEntries(log.columns.map((name, i) => [name, i]));
  const base = 100000;
  let now = base, frame = null;
  sandbox.performance = { now: () => now };
  sandbox.replayReading = () => frame;
  run(`drawBackground=drawHitZone=drawBird=drawCoin=()=>{};
    comfort=null; songPreferences[${JSON.stringify(log.song)}]=${+log.keyShift || 0};
    scoringSelect.value=${JSON.stringify(log.scoring)};
    micDelay=${(log.micDelayMs || 0) / 1000};
    startGame(${JSON.stringify(log.song)}); micEnabled=true; micReady=true; keyRatio=-1; touchHeld=false;
    getBackingTrackTime=()=>replayReading().songTime;
    detectPitch=()=>{const r=replayReading();
      pitchReading={...pitchReading,frequency:r.hz>0?r.hz:-1,weakFrequency:r.weakHz>0?r.weakHz:-1,voiced:r.hz>0,confidence:r.confidence??0,rms:r.rms??0,reason:r.reason};
      return pitchReading.frequency};`);
  const problems = [];
  if (run('pipeSchedule.length') !== log.notes.length) problems.push(`the song now has ${run('pipeSchedule.length')} notes, the log had ${log.notes.length}`);
  run(`lastTime=${base + log.frames[0][C.ms]}`);
  let played = 0;
  for (const f of log.frames) {
    if (run('state') !== 'playing') break;
    now = base + f[C.ms];
    frame = { songTime: f[C.songTime], hz: f[C.hz], weakHz: f[C.weakHz], confidence: f[C.confidence], rms: f[C.rms],
      reason: typeof f[C.reader] === 'number' ? log.readerCodes[f[C.reader]] : f[C.reader] };
    run(`gameLoop(${now})`);
    played++;
  }
  const replayed = JSON.parse(run('JSON.stringify(flightLog ?? lastFlightLog)'));
  replayed.score = run('typeof score==="number"?score:null');
  replayed.faintHintMs = run('typeof faintVoiceMs==="number"?Math.round(faintVoiceMs):null') ?? replayed.faintHintMs;
  replayed.judgements = JSON.parse(run('JSON.stringify(typeof judgementCounts==="object"?judgementCounts:null)')) ?? replayed.judgements;
  return { replayed, played, problems, run };
}

// What a player would feel, measured the same way on the recorded and the replayed frames.
function flightStats(log) {
  const C = Object.fromEntries(log.columns.map((name, i) => [name, i])), F = log.frames;
  let wrongOctave = 0, believed = 0, travel = 0, swings = [], lastSwing = -Infinity, flips = 0, lastDir = 0, start = 0;
  for (let i = 0; i < F.length; i++) {
    const f = F[i];
    if (f[C.trusted] && f[C.hz] > 0) {
      believed++;
      if (f[C.centsOff] !== null && Math.abs(f[C.centsOff]) >= 900) wrongOctave++;
    }
    if (i) {
      const d = f[C.birdY] - F[i - 1][C.birdY];
      travel += Math.abs(d);
      if (f[C.singing] && Math.abs(d) >= .5) { const s = Math.sign(d); if (lastDir && s !== lastDir) flips++; lastDir = s; }
    }
    // A swing: the bird covers more than 150px inside 350ms while the voice is on.
    while (f[C.ms] - F[start][C.ms] > 350) start++;
    if (f[C.singing] && Math.abs(f[C.birdY] - F[start][C.birdY]) > 150 && f[C.ms] - lastSwing > 500) {
      swings.push(f[C.songTime].toFixed(1)); lastSwing = f[C.ms];
    }
  }
  return { believed, wrongOctave, travel: Math.round(travel), swings, flips };
}

if (require.main === module) {
  const dir = path.resolve(__dirname, '../debug-logs');
  let [file, out] = process.argv.slice(2);
  if (!file) {
    const logs = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => /^flight-.*\.json$/.test(n)).sort() : [];
    if (!logs.length) { console.log('No flight logs in debug-logs/ yet. Play a song from start-game.bat first.'); process.exit(1); }
    file = path.join(dir, logs.at(-1));
  }
  const log = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { replayed, played, problems } = replayFlightLog(log);
  console.log(`${path.basename(file)}  ${log.song} (${log.part})  recorded on build ${log.build}, replayed on build ${replayed.build}; ${played} of ${log.frames.length} frames`);
  for (const problem of problems) console.log('WARNING: ' + problem);
  const a = flightStats(log), b = flightStats(replayed);
  const C = Object.fromEntries(log.columns.map((name, i) => [name, i])), R = Object.fromEntries(replayed.columns.map((name, i) => [name, i]));
  let worst = 0; for (let i = 0; i < Math.min(log.frames.length, replayed.frames.length); i++) worst = Math.max(worst, Math.abs(log.frames[i][C.birdY] - replayed.frames[i][R.birdY]));
  const row = (label, x, y) => console.log(`  ${label.padEnd(46)} ${String(x).padStart(8)} ${String(y).padStart(8)}`);
  row('', 'recorded', 'now');
  row('believed readings an octave or more off the note', a.wrongOctave, b.wrongOctave);
  row('big swings (over 150px inside 350ms)', a.swings.length, b.swings.length);
  row('bird travel in px over the run', a.travel, b.travel);
  row('direction changes while singing', a.flips, b.flips);
  row('score', log.score ?? '-', replayed.score ?? '-');
  const hint = value => Number.isFinite(value) ? (value / 1000).toFixed(1) : '-';
  row('seconds the "Too quiet" hint was on screen', hint(log.faintHintMs), hint(replayed.faintHintMs));
  console.log(`  judgements recorded ${JSON.stringify(log.judgements)}  now ${JSON.stringify(replayed.judgements)}`);
  console.log(`  swings recorded at: ${a.swings.join(', ') || 'none'}`);
  console.log(`  swings now at:      ${b.swings.join(', ') || 'none'}`);
  console.log(`  largest difference in bird height between the recording and the replay: ${worst.toFixed(1)}px` +
    (log.build === replayed.build ? ' (same build: should be near 0, it shows how faithful the replay is)' : ''));
  if (out) { fs.writeFileSync(out, JSON.stringify(replayed)); console.log('replayed log saved as ' + out); }
}
module.exports = { replayFlightLog, flightStats };
