// Summarise a flight log saved by the game (debug-logs/flight-*.json, or a downloaded one).
//   node tools/flight-report.cjs                 newest log in debug-logs/
//   node tools/flight-report.cjs <file> [from to]  one file; with two song times, also list those frames
const fs = require('node:fs'), path = require('node:path');
const dir = path.resolve(__dirname, '../debug-logs');
let [file, from, to] = process.argv.slice(2);
if (!file) {
  const logs = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => /^flight-.*\.json$/.test(n)).sort() : [];
  if (!logs.length) { console.log('No flight logs in debug-logs/ yet. Play a song from start-game.bat first.'); process.exit(1); }
  file = path.join(dir, logs.at(-1));
}
const log = JSON.parse(fs.readFileSync(file, 'utf8'));
const col = name => log.columns.indexOf(name);
const C = Object.fromEntries(log.columns.map(n => [n, col(n)]));
const F = log.frames, n = F.length;
const pct = (count, total = n) => total ? (100 * count / total).toFixed(0) + '%' : '-';
const q = (values, p) => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
console.log(`${path.basename(file)}  build ${log.build}  ${log.song} (${log.part})  ended: ${log.endedBy}`);
console.log(`started ${log.startedAt}  key shift ${log.keyShift}  scoring ${log.scoring}  score ${log.score}  best combo ${log.bestCombo}  ${JSON.stringify(log.judgements)}`);
console.log(`device: ${log.userAgent}`);
console.log(`screen ${log.screen.join('x')}  mic ${JSON.stringify(log.mic)}`);
const seconds = (F.at(-1)[C.ms] - F[0][C.ms]) / 1000;
console.log(`frames ${n} over ${seconds.toFixed(1)}s = ${(n / seconds).toFixed(0)} fps; frame time typical ${log.frameMs.typical.toFixed(1)}ms, slow ${log.frameMs.slow.toFixed(1)}ms, worst ${log.frameMs.worst.toFixed(0)}ms`);
// Clock: song time should advance exactly as fast as real time.
const clock = F.slice(1).map((f, i) => Math.abs((f[C.songTime] - F[i][C.songTime]) * 1000 - (f[C.ms] - F[i][C.ms])));
console.log(`song clock vs real clock: typical ${q(clock, .5).toFixed(1)}ms, slow ${q(clock, .95).toFixed(1)}ms, worst ${q(clock, 1).toFixed(0)}ms off per frame`);
const inputs = [0, 0, 0, 0]; for (const f of F) inputs[f[C.input]]++;
console.log('input: ' + log.inputCodes.map((name, i) => `${name} ${pct(inputs[i])}`).join(', '));
const voiced = F.filter(f => f[C.hz] > 0), conf = voiced.map(f => f[C.confidence]).filter(Number.isFinite);
const reasons = {}; for (const f of F) { const r = typeof f[C.reader] === 'number' ? log.readerCodes[f[C.reader]] : f[C.reader]; reasons[r] = (reasons[r] || 0) + 1; }
console.log(`pitch reader: ${Object.entries(reasons).map(([k, v]) => `${k} ${pct(v)}`).join(', ')}`);
if (conf.length) console.log(`confidence when voiced: low ${q(conf, .05)}, typical ${q(conf, .5)}; below 0.90: ${pct(conf.filter(c => c < .9).length, conf.length)}`);
console.log(`voiced but not believed (candidates): ${voiced.filter(f => !f[C.trusted]).length} frames`);
if (C.guard !== undefined) {
  const folds = {}; for (const f of F) if (f[C.guard]) folds[f[C.guard]] = (folds[f[C.guard]] || 0) + 1;
  const total = Object.values(folds).reduce((a, b) => a + b, 0);
  console.log(`overtone guard corrected ${total} frames (${pct(total, voiced.length)} of voiced)` +
    (total ? ': ' + Object.entries(folds).map(([step, count]) => `${count} moved ${step > 0 ? '+' : ''}${step} semitones`).join(', ') : ''));
}
const rms = voiced.map(f => f[C.rms]).filter(Number.isFinite);
if (rms.length) console.log(`loudness when voiced: typical ${q(rms, .5)}, quiet end ${q(rms, .1)} (for scale: the faint first half of the 2026-12-08 Twinkle run read about 0.03 and misread often, the clean half 0.47)`);
if (log.faintHintMs !== undefined) console.log(`"Too quiet" hint was on screen for ${(log.faintHintMs / 1000).toFixed(1)}s`);
if (log.leak) { // since build 2027-01-02.3: the game's own music in the microphone
  const on = log.leak.onMs / 1000, loud = F.filter(f => f[C.music] > 0).map(f => f[C.music]), note = F.filter(f => f[C.noteMidi] !== null);
  console.log(on < 1 ? 'speaker leak: none found (headphones, or the music never reached the microphone)' :
    `speaker leak: the music was in the microphone and was taken away for ${on.toFixed(1)}s of ${seconds.toFixed(1)}s` +
    ` (arrives ${log.leak.delayMs ?? '?'}ms late; guide melody ${log.guide ? 'on' : 'off'}); music loudness there: typical ${q(loud, .5)}, loud end ${q(loud, .9)}`);
  const shut = note.filter(f => log.readerCodes[f[C.reader]] === 'music').length;
  if (on >= 1) console.log(`  while a note was due, ${pct(shut, note.length)} was ignored as music (nobody singing, or a voice under a quarter of the music's loudness); ` +
    `"Music too loud" shown for ${(log.leak.hintMs / 1000).toFixed(1)}s; lost track ${log.leak.forgot} times, sound gaps ${log.leak.lost}`);
}
// Voice runs and gaps
let runs = [], current = null;
for (const f of F) { if (f[C.hz] > 0) { current ??= { start: f[C.songTime], frames: 0 }; current.frames++; current.end = f[C.songTime]; } else if (current) { runs.push(current); current = null; } }
if (current) runs.push(current);
console.log(`voice came in ${runs.length} times; ${runs.filter(r => r.frames <= 3).length} of those lasted 3 frames or less (blips)`);
// While a note was due: how far off, and how often singing at all
const due = F.filter(f => f[C.noteMidi] !== null), sung = due.filter(f => f[C.hz] > 0 && f[C.centsOff] !== null);
if (due.length) {
  const off = sung.map(f => Math.abs(f[C.centsOff]));
  console.log(`while a note was due: voice heard ${pct(sung.length, due.length)} of the time; within 65 cents ${pct(off.filter(c => c <= 65).length, sung.length)}; an octave or more off ${pct(off.filter(c => c >= 1100).length, sung.length)}; typical miss ${q(off, .5)} cents`);
}
const registers = [...new Set(F.map(f => f[C.register]))]; console.log(`octave register used: ${registers.join(', ')}`);
// Bird motion
const moves = [], changes = [];
for (let i = 1; i < n; i++) {
  const dt = (F[i][C.ms] - F[i - 1][C.ms]) / 1000; if (dt <= 0) continue;
  const v = (F[i][C.birdY] - F[i - 1][C.birdY]) / dt; moves.push([Math.abs(F[i][C.birdY] - F[i - 1][C.birdY]), i]);
  if (i > 1) { const dt0 = (F[i - 1][C.ms] - F[i - 2][C.ms]) / 1000; if (dt0 > 0) changes.push([Math.abs(v - (F[i - 1][C.birdY] - F[i - 2][C.birdY]) / dt0), i]); }
}
console.log(`bird: biggest move in one frame ${q(moves.map(m => m[0]), 1).toFixed(0)}px (95% of frames under ${q(moves.map(m => m[0]), .95).toFixed(1)}px); biggest speed change in one frame ${q(changes.map(m => m[0]), 1).toFixed(0)}px/s`);
// Reversals: how often the bird changes direction per second while singing (wobble)
let flips = 0, last = 0, singing = 0;
for (let i = 1; i < n; i++) { if (!F[i][C.singing]) continue; singing++; const d = F[i][C.birdY] - F[i - 1][C.birdY]; if (Math.abs(d) < .5) continue; const s = Math.sign(d); if (last && s !== last) flips++; last = s; }
console.log(`bird direction changes while singing: ${(flips / Math.max(.001, singing * seconds / n)).toFixed(1)} per second`);
// Target jumps the spring was asked to follow
const jumps = []; for (let i = 1; i < n; i++) { const a = F[i][C.target], b = F[i - 1][C.target]; if (a !== null && b !== null && F[i][C.singing] && Math.abs(a - b) > .2) jumps.push(F[i][C.songTime].toFixed(2)); }
console.log(`target jumped by more than 0.2 of the lane ${jumps.length} times${jumps.length ? ' at ' + jumps.slice(0, 20).join(', ') + (jumps.length > 20 ? ' ...' : '') : ''}`);
console.log('worst frames (song time, move px): ' + moves.sort((a, b) => b[0] - a[0]).slice(0, 6).map(([m, i]) => `${F[i][C.songTime].toFixed(2)}s ${m.toFixed(0)}px`).join(', '));
if (from !== undefined && to !== undefined) {
  console.log('\n' + log.columns.join('\t'));
  for (const f of F) if (f[C.songTime] >= +from && f[C.songTime] <= +to) console.log(f.join('\t'));
}
