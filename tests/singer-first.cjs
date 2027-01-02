// The three changes of 2027-01-02: a song clock that cannot jump back, a judge that allows for the
// device's own delay, and a Voice that belongs to the singer, not to the song.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {run, sandbox} = gameHarness();

// 1. THE CLOCK. A phone's output timestamp restarted in the middle of Galvin's Two Tigers run.
let wall = 0;
sandbox.performance = {now: () => wall};
run(`var fake={currentTime:0,state:'running',baseLatency:.01,outputLatency:.05,lag:.05,base:0,getOutputTimestamp(){
  return {contextTime:this.currentTime-this.lag-this.base,performanceTime:performance.now()}},close(){return Promise.resolve()}};
  backingCtx=fake;backingStartTime=0;`);
let last = -Infinity, worst = 0;
for (let ms = 1000; ms <= 40000; ms += 10) {
  wall = ms;
  run(`fake.currentTime=${ms / 1000};fake.base=${ms >= 15000 ? 14.7 : 0};`);
  const t = run('getBackingTrackTime()');
  assert.ok(t >= last, `the song went back at ${ms} ms: ${last} -> ${t}`);
  worst = Math.max(worst, Math.abs(t - (ms / 1000 - .05))); last = t;
}
assert.ok(worst < .02, `the clock stays with the music (${worst.toFixed(3)} s out at worst)`);
// Headphones that really are slower are followed, after half a second, without going back.
run('fake.base=0;fake.lag=.25;');
for (let ms = 40000; ms <= 42000; ms += 10) { wall = ms; run(`fake.currentTime=${ms / 1000}`); const t = run('getBackingTrackTime()'); assert.ok(t >= last); last = t; }
assert.ok(Math.abs(last - 41.75) < .01, 'a real change of delay is followed');
// The next song starts its own clock.
run(`backingCtx={...fake,currentTime:1,lag:.05,base:0};backingStartTime=0;`);
assert.ok(run('getBackingTrackTime()') < 1, 'a new song does not inherit the old clock');
run('backingCtx=null;backingStartTime=null;');

// 2. THE DELAY. Beeps of the real length and pitch in noise, arriving late by a known time.
run(`function hear(delay,{noise=.002,loud=.02,tone=0}={}){
  const rate=48000,block=240,total=Math.round(rate*DELAY_LISTEN_SECONDS),x=new Float32Array(total);let seed=1;
  for(let i=0;i<total;i++){seed=(seed*16807)%2147483647;x[i]=(seed/1073741823.5-1)*noise+tone*Math.sin(i*2*Math.PI*220/rate);}
  if(delay!==null)for(const b of DELAY_BEEPS){const a=Math.round((b+delay)*rate);for(let i=0;i<DELAY_BEEP_SECONDS*rate&&a+i<total;i++)x[a+i]+=loud*Math.sin(i*2*Math.PI*DELAY_BEEP_HZ/rate);}
  const heard=[];for(let i=0;i+block<=total;i+=block)heard.push([(i+block)/rate,tonePower(x,i,block,DELAY_BEEP_HZ,rate)]);
  return readMicDelay(heard);}`);
for (const delay of [.02, .08, .12, .2, .35]) {
  const got = run(`hear(${delay})`);
  assert.ok(Math.abs(got - delay) <= .008, `${delay} s read as ${got}`);
  assert.ok(Math.abs(run(`hear(${delay},{tone:.1})`) - delay) <= .01, 'also while somebody hums');
}
assert.equal(run('hear(null)'), null, 'headphones: no beep, no guess');
assert.equal(run('hear(.12,{noise:.3})'), null, 'a noisy room: no guess');
// The judge uses it: the same voice, 0.3 s behind, is a Miss with no allowance and Perfect with the right one.
function sing(delay, allowed) {
  return run(`(()=>{currentSong='twinkle';songPreferences.twinkle=0;playMode='quick';drawBackground=drawHitZone=drawBird=drawCoin=()=>{};
    startGame('twinkle');micReady=micEnabled=true;micDelay=${allowed};noteJudgements=noteJudgements.slice(0,6);
    let now=0;detectPitch=()=>{const n=noteJudgements.find(e=>now-${delay}>=e.note.t&&now-${delay}<e.end-.03);
      const hz=n?hzOf(n.note.midi):-1;pitchReading={...pitchReading,frequency:hz,voiced:hz>0,confidence:.95,rms:.1,audioTime:now};return hz;};
    const end=noteJudgements.at(-1).end+1;
    for(now=noteJudgements[0].note.t-1;now<end;now+=.01){gameTime=now;sampleVoice(now,0);}
    return noteJudgements.map(e=>e.result?.name).join()})()`);
}
assert.equal(sing(.3, .3), Array(6).fill('Perfect').join());
assert.notEqual(sing(.45, 0), Array(6).fill('Perfect').join());
// Keys and touch have no microphone in the way, and the comparison flights keep their own clock.
run("micDelay=null"); assert.equal(run('micDelayFor()'), run('MIC_DELAY_DEFAULT'));
run("comparison={view:'A'}"); assert.equal(run('micDelayFor()'), 0); run('comparison=null');

// 3. THE VOICE. One pick for every song; the game picks the octave that puts each song nearest to it.
run('comfort=null;songPreferences={};');
for (const voice of ['Low', 'Medium', 'High']) for (const mode of ['full', 'quick']) {
  run(`guideVoice='${voice}';playMode='${mode}';`);
  for (const key of JSON.parse(run('JSON.stringify(Object.keys(SONG_DATA).filter(k=>SONG_DATA[k].notes.length))'))) {
    const got = JSON.parse(run(`(()=>{const b=songKeyBounds('${key}');return JSON.stringify({...b,shift:songShift('${key}'),centre:midiOf(CAL_RANGE_FREQS['${voice}'])+4.5})})()`));
    assert.equal(Math.abs(got.shift % 12), 0, `${key}: the music keeps its own key`);
    const middle = (got.low + got.high) / 2 + got.shift;
    if (got.shift > got.min + 11 && got.shift < got.max - 11)
      assert.ok(Math.abs(middle - got.centre) <= 6.01, `${voice} ${key} ${mode}: ${middle} is the octave nearest ${got.centre}`);
  }
}
run("playMode='quick'");
// RUSHED AND DRAGGED NOTES count in Timing, for nothing (Galvin, 2027-01-02). The tune sung in full, but
// for one stretch well ahead of the music: those notes are missed, and Timing has to say why.
{
  const h=gameHarness({mode:'quick',view:'lanes'});
  h.run("startGame('littlebunny')");
  const sing=(shift,away=0)=>JSON.parse(h.run(`(()=>{startGame('littlebunny');judgementLastTime=noteJudgements[0].note.t-1;
    const list=noteJudgements.map((e,i)=>({a:e.note.t+(i>=12&&i<26?${shift}:0),b:e.end+(i>=12&&i<26?${shift}:0),m:singTargetMidi(e)+(i>=12&&i<26?${away}:0)}));
    for(let t=noteJudgements[0].note.t-1;t<noteJudgements.at(-1).end+1;t+=.01){const n=list.find(x=>t>=x.a&&t<x.b);gameTime=t;updateNoteJudgements(t,n?n.m:null)}
    return JSON.stringify({...performanceSummary(),miss:judgementCounts.Miss})})()`));
  const onTime=sing(0),rushed=sing(-.45),dragged=sing(.5),wrong=sing(0,1.5);
  assert.equal(onTime.rank,'SS');assert.equal(onTime.timing.drifted,0);
  assert.ok(rushed.miss>=5,'rushed notes are still missed');
  assert.ok(rushed.timing.drifted>=rushed.miss*.6,JSON.stringify(rushed));assert.equal(rushed.timing.side,'early');
  assert.ok(rushed.timing.points<85,'Timing shows the rush');
  assert.ok(dragged.timing.drifted>=3);assert.equal(dragged.timing.side,'late');
  assert.ok(wrong.miss>=10);assert.ok(wrong.timing.drifted<=1,'wrong notes say nothing about timing');
}
// A SOUND THE READER IS NEARLY SURE OF counts for the judge, but only while somebody is singing.
{
  const h=gameHarness({mode:'quick',view:'lanes'});
  const weak=(rms,level)=>h.run(`voiceLevel=${level};pitchReading={...pitchReading,frequency:-1,voiced:false,weakFrequency:146.8,rms:${rms}};weakReading()`);
  assert.equal(weak(.10,.12),146.8);
  assert.equal(weak(.03,.12),-1,'far quieter than the voice: that is the music');
  assert.equal(weak(.10,null),-1,'nobody has sung yet');
  const read=noise=>h.run(`(()=>{let seed=11;const x=new Float32Array(4096);for(let i=0;i<x.length;i++){seed=seed*16807%2147483647;x[i]=.1*Math.sin(2*Math.PI*146.8*i/48000)+${noise}*(seed/1073741823-1)}return analysePitchPCM(x,48000)})()`);
  assert.ok(read(0).voiced&&read(0).weakFrequency===undefined);
  const rough=read(.16);assert.equal(rough.voiced,false);assert.ok(Math.abs(1200*Math.log2(rough.weakFrequency/146.8))<60,JSON.stringify(rough));
  assert.equal(read(3).voiced,false);
}
console.log('PASS: clock restart, slower headphones, beeps read at five delays, the judge allows for the delay, one Voice for every song.');
