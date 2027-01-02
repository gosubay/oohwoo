// Are a song's notes right? Plays the ORIGINAL SINGER (separated/vocals) through the game's own pitch
// reader and judge, as if they were the player. If the chart is right they get an S or close to it.
//
//   node tools/check-charts-with-singer.cjs            every recorded song (about a minute)
//   node tools/check-charts-with-singer.cjs baluobo    one song, with every note that was not Perfect
//
// What it cannot tell: where several people sing at once (The More We Get Together, the end of Chan Mali
// Chan and Little Bunny) the reader hears a chord, not the tune, and reports misses that are not chart
// faults. It is a check against the recording, never a stand-in for Galvin listening. Needs ffmpeg.
const fs = require('node:fs'), path = require('node:path'), {execFileSync} = require('node:child_process');
const {gameHarness} = require('../tests/game-harness.cjs');
const root = path.join(__dirname, '..'), rate = 48000, only = process.argv[2];
const charts = JSON.parse(fs.readFileSync(path.join(root, 'docs/catalogue-analysis/charts.json'), 'utf8'));
const {run, sandbox} = gameHarness({view: 'lanes'});
const say = console.log;
const WEIGHT = {Perfect: 1, Great: .8, Good: .5, Miss: 0};
for (const [key, chart] of Object.entries(charts)) {
  if (only && key !== only) continue;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(root, 'separated/vocals', chart.recording + '.mp3'),
    '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], {maxBuffer: 1e9});
  sandbox.PCM = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const notes = JSON.parse(run(`(()=>{
    const key=${JSON.stringify(key)};currentSong=key;playMode='full';songPreferences[key]=0;scoringMode='strict';startGame(key);
    const track=[],end=Math.min(PCM.length/${rate}-.1,noteJudgements.at(-1).end+.3);
    for(let t=.06;t<end;t+=.01){const i=Math.round(t*${rate}),r=analysePitchPCM(PCM.subarray(i-2048,i+2048),${rate});
      track.push([t,r.frequency>0&&r.rms>.004?midiOf(r.frequency):null]);}
    for(const e of noteJudgements)e.samples=track.filter(([t])=>t>=e.note.t-SING_EARLY_SECONDS&&t-.01<=e.end+SING_LATE_SECONDS)
      .map(([t,m])=>({a:t-.01,b:t,m,error:m===null?null:100*Math.abs(m-e.note.midi-12*Math.round((m-e.note.midi)/12))}));
    return JSON.stringify(noteJudgements.map(e=>{const heard=e.samples.filter(s=>s.m!==null&&s.a>=e.note.t+.03&&s.b<=e.end).map(s=>s.m).sort((a,b)=>a-b);
      return {word:e.note.lyric,t:e.note.t,midi:e.note.midi,grade:gradeNote(e).name,heard:heard[heard.length>>1]??null}}));
  })()`));
  const quick = run(`songPlay(${JSON.stringify(key)},'quick').notes.length`);
  const points = list => (100 * list.reduce((sum, n) => sum + WEIGHT[n.grade], 0) / list.length).toFixed(0);
  say(`${key.padEnd(14)} Quick play ${points(notes.slice(0, quick)).padStart(3)}%   Full song ${points(notes).padStart(3)}%   missed ${notes.filter(n => n.grade === 'Miss').length} of ${notes.length}`);
  if (only) for (const n of notes) if (n.grade !== 'Perfect')
    say(`  ${n.t.toFixed(2).padStart(7)} s  ${(n.word || '-').padEnd(10)} chart ${n.midi}  singer ${n.heard === null ? 'not heard' : n.heard.toFixed(1)}  ${n.grade}`);
}
process.exit(0);
