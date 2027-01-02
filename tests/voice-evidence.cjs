// Regression cases use the actual detector on generated PCM. No live microphone.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {run, sandbox, element} = gameHarness();
let now = 1000;
sandbox.performance = { now: () => now };
run(`currentSong='twinkle'; songPreferences.twinkle=0;
  drawBackground=drawHitZone=drawBird=drawCoin=()=>{};
  let at=0; getBackingTrackTime=()=>at;
  function singleNote(end=1) {
    startGame('twinkle'); micReady=micEnabled=true; lastTime=1000;
    pipeSchedule=buildPipes([{t:0,end,midi:62,ratio:0,phrase:1}]);
    noteJudgements=[makeNoteJudgement(pipeSchedule[0])];
    gameTime=judgementLastTime=at=0;
  }`);
const grade = samples => run(`gradeNote({note:{t:0},end:1,samples:${JSON.stringify(samples)}})`);
const s = (a,b,error=0)=>({a,b,error});
assert.equal(grade([s(-.25,0),s(0,1,null)]).name,'Miss','a voice before the note cannot fill it');
assert.equal(grade([s(0,.3,null),s(.3,1)]).name,'Perfect','pitch first: a late entry keeps its grade');
assert.equal(grade([s(-.2,.1),s(.1,1)]).name,'Perfect','a hold crossing onset counts');
assert.equal(grade([s(-.2,-.01),s(-.01,.05,null),s(.05,.81),s(.81,1,null)]).name,'Perfect','most of the sung part held');
run(`singleNote();for(let i=0;i<5;i++){for(let n=1;n<=4;n++)updateNoteJudgements(n*.05,62);updateNoteJudgements(0,null)}updateNoteJudgements(1,null)`);
assert.equal(run('score'),0,'a clock regression must not score the same duration twice');
run(`startGame('chanmalichan');const shortest=noteJudgements.reduce((a,b)=>a.end-a.note.t<b.end-b.note.t?a:b);
  judgementLastTime=shortest.note.t-.8;
  updateNoteJudgements(shortest.end,shortest.note.midi+songShift(currentSong));updateNoteJudgements(shortest.end+.25,null)`);
assert.equal(run('shortest.result.name'),'Miss','one observation after a stall cannot fill a 60ms note');

run(`singleNote();audioCtx={state:'running',sampleRate:48000,currentTime:9};
  pitchBuffer=new Float32Array(4096);
  analyser={getFloatTimeDomainData(a){for(let i=0;i<a.length;i++)a[i]=.1*Math.sin(i*2*Math.PI*hzOf(62)/48000)}};`);
for(let i=1;i<=60;i++){now+=1000/60;run(`at=${i}/60;gameLoop(${now})`)}
assert.equal(run('score'),0,'a frozen microphone cannot fill a note');
assert.doesNotMatch(element('pitchFeedback').textContent,/On pitch/);
run(`singleNote(.08);detectPitch=()=>{
  const hz=at<=.04?hzOf(62):-1;
  pitchReading={...pitchReading,frequency:hz,voiced:hz>0,confidence:.87,audioTime:at,rms:.01};
  return hz;
}`);
for(let i=1;i<=8;i++){now+=10;run(`at=${i}/100;gameLoop(${now})`);
  assert.doesNotMatch(element('pitchFeedback').textContent,/On pitch/)}
assert.equal(run('score'),0,'a short unconfirmed attack is not a good note');
run(`singleNote();gameTime=.1;singingToRatio(hzOf(74))`);now+=400;
run('singingToRatio(hzOf(74))');
assert.equal(run('registerOffset'),0,'two isolated readings cannot prove a register change');
run(`singleNote();pipeSchedule=buildPipes([{t:0,end:1,midi:62,ratio:0,phrase:1},{t:1,end:2,midi:74,ratio:1,phrase:2}]);
  noteJudgements=pipeSchedule.map(n=>makeNoteJudgement(n));`);
for(let i=1;i<=135;i++){now+=1000/60;run(`gameTime=${i}/60;singingToRatio(hzOf(62));updateNoteJudgements(gameTime,trackedMidi)`)}
assert.equal(run('judgementCounts.Perfect'),2,'the right note counts in any octave (Galvin, 2027-01-02)');
for(const [wrong,why] of [[61,'a semitone out'],[69,'a fifth up'],[68,'a tritone out']]) {
  run('singleNote()');
  for(let i=1;i<=75;i++) run(`gameTime=${i}/60;updateNoteJudgements(gameTime,${wrong})`);
  assert.equal(run('judgementCounts.Miss'),1,why+' is still a wrong note');
}
for(const octave of [50,74,86]) {
  run('singleNote()');
  for(let i=1;i<=75;i++) run(`gameTime=${i}/60;updateNoteJudgements(gameTime,${octave})`);
  assert.equal(run('judgementCounts.Perfect'),1,'octave '+octave);
}
console.log('PASS: onset continuity, unobserved gaps, frozen PCM, unconfirmed attacks, and register ambiguity.');

// Feed the same 10 ms observations with a render gap and a capture gap.
// Rendering at a different refresh rate must not alter the note decisions.
function cadence(fps) {
  const h=gameHarness();
  let wall=0;
  h.sandbox.performance={now:()=>wall};
  h.run(`let clock=0; getBackingTrackTime=()=>clock;
    drawBackground=drawHitZone=drawCoin=drawBird=()=>{};
    songPreferences.twinkle=0; micEnabled=micReady=true; startGame('twinkle');
    voiceTimer=1; // Drive the independent timer ourselves.
    pipeSchedule=buildPipes([62,64,66,69,69].map((midi,i)=>({
      t:i*.4,end:(i+1)*.4,midi,ratio:pitchLane(midi-62),phrase:1
    })));
    noteJudgements=pipeSchedule.map(n=>makeNoteJudgement(n));
    detectPitch=()=>{
      const hz=clock<.4?hzOf(62):clock<.8?hzOf(64):clock<1.2?-1:hzOf(69);
      pitchReading={...pitchReading,frequency:hz,voiced:hz>0,audioTime:clock,rms:.1,reason:hz>0?'voiced':'quiet',confidence:.98};
      return hz;
    }`);
  let render=0;
  for(let ms=0;ms<=2050;ms++){
    wall=ms;
    if(ms%10===0 && !(ms>1200 && ms<1580)) h.run(`sampleVoice(clock=${ms/1000},0)`);
    if(ms>=render){
      if(ms<340 || ms>630) h.run(`clock=${ms/1000};gameLoop(${ms})`);
      render+=1000/fps;
    }
  }
  return Array.from(h.run('noteJudgements.map(e=>e.result.name)'));
}
for(const fps of [30,60,120,200]) {
  assert.deepEqual(cadence(fps), ['Perfect','Perfect','Miss','Miss','Perfect'], fps+' fps');
}
console.log('PASS: identical decisions at 30, 60, 120 and 200 fps across render and capture gaps.');
