// Synthetic frame values only. Never requires a local player's logs.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {analyse,compare} = require('../tools/compare-voice.cjs');
const notes = gameHarness({mode:'full'}).run("songPlay('jinglebells').notes.map(n=>[n.t,n.end,n.midi])");
function fixture(leak) {
  const frames = [];
  for (let ms=1900; ms<=40500; ms+=10) {
    const t=ms/1000, i=notes.findIndex(([a,b])=>t>=a && t<b);
    const voiced=i>=4 || (leak && i===0);
    // Recorded pitch two octaves up, corrected by the guard then register.
    const hz=voiced ? 440*2**((notes[i][2]+24-69)/12) : 0;
    frames.push([ms,t,hz,voiced ? (i===0 ? .01 : .2) : 0,voiced ? 0 : i===1 ? 2 : 1,voiced ? 1 : 0,voiced ? -12 : 0,12]);
  }
  return {song:'jinglebells',part:'Melody practice',scoring:'strict',keyShift:0,build:'test',endedBy:'song-complete',
    micEnabled:true,micReady:true,mic:{sampleRate:48000,settings:{echoCancellation:true,noiseSuppression:false,autoGainControl:false}},
    judgements:{Perfect:leak ? 94 : 93, Great:0, Good:0, Miss:leak ? 3 : 4},notes,frames,
    columns:['ms','songTime','hz','rms','reader','input','guard','register'],
    readerCodes:['voiced','quiet','aperiodic'],inputCodes:['none','mic','keys']};
}
const a=fixture(true), b=fixture(false);
const {silent,sung,focus}=analyse(a);
assert.deepEqual(silent,{frames:120,voiced:30,weak:30,median:.01,quiet:60,aperiodic:30,other:0,notes:4,misses:3});
assert.equal(sung.notes,93);
assert.equal(sung.frames,3630);
assert.equal(sung.voiced,sung.frames);
assert.equal(sung.misses,0);
assert.equal(focus.notes,7);
assert.equal(focus.frames,270);
// Keep the same total but shift one miss across the control boundary. The
// recorded per-note grade must win, even when the rounded frames disagree.
const noteGrades=Array(97).fill('Perfect');
noteGrades.fill('Miss',2,5);
const saved={...a,noteGrades};
assert.equal(analyse(saved).silent.misses,2);
assert.equal(analyse(saved).sung.misses,1);
assert.throws(()=>analyse({...b,noteGrades}),/grades/);
assert.throws(()=>analyse({...a,noteGrades:noteGrades.slice(1)}),/grades/);
assert.match(compare(saved,b),/recorded note grades[\s\S]*estimated grades/);
const report=compare(a,b);
assert.match(report,/Headphones[\s\S]*misses 4\/4.*voiced 0\/120/);
assert.doesNotMatch(report,/WARNING|NaN|Infinity/);
assert.match(compare(a,{...a,build:'other'}),/Identical runs[\s\S]*Different build/);
for(const [change,message] of [
  [{song:'twinkle'},/Jingle/],[{scoring:'relaxed'},/strict/],[{endedBy:'left-early'},/Finish/],
  [{notes:[[2,2.4,55],...notes.slice(1)]},/timing/],[{columns:a.columns.slice(1)},/columns/],
  [{frames:a.frames.slice(0,-100)},/coverage/],[{frames:[[]]},/Malformed/]
]) assert.throws(()=>analyse({...a,...change}),message);
console.log('PASS: Jingle control windows, pitch corrections, recorded and estimated misses, warnings and invalid logs.');
