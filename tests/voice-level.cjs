// Faint-voice hint (2026-12-08). On the owner's real run the voice reached the reader at a loudness
// of about 0.03 for 30 seconds: the reader lost it for a third to a half of each note and misheard
// the rest. The game now tells the player to sing louder or closer. Limits: FAINT_RMS / FAINT_CLEAR_RMS.
const assert=require('node:assert/strict');
const {gameHarness}=require('./game-harness.cjs');
const {run,sandbox,element}=gameHarness();
let now=1000;sandbox.performance={now:()=>now};
run('drawBackground=drawHitZone=drawBird=drawCoin=()=>{};getBackingTrackTime=()=>null;');
sandbox.reading={hz:-1,rms:0};
run(`detectPitch=()=>{pitchReading={...pitchReading,frequency:reading.hz,voiced:reading.hz>0,confidence:.96,rms:reading.rms,reason:reading.hz>0?'voiced':'quiet'};return reading.hz}`);
const begin=()=>run(`comfort=null;songPreferences.twinkle=0;startGame('twinkle');micEnabled=true;micReady=true;keyRatio=-1;touchHeld=false;gameTime=0;lastTime=${now}`);
const frames=seconds=>{for(let i=0;i<Math.round(seconds*60);i++){now+=1000/60;run(`gameLoop(${now})`)}};
const sing=(rms,seconds)=>{sandbox.reading={hz:150,rms};frames(seconds)};
const silent=seconds=>{sandbox.reading={hz:-1,rms:.001};frames(seconds)};
const status=()=>element('micStatus').textContent;

// A faint voice: nothing for the first second, then the hint.
begin();sing(.03,.8);
assert.equal(run('faintVoice'),false,'under a second of singing is not judged');
sing(.03,.4);
assert.equal(run('faintVoice'),true,'a steadily faint voice shows the hint');
assert.match(status(),/Too quiet/,'the hint is on the microphone line');
// Singing up clears it quickly; a small rise does not make it flicker.
sing(.06,1.5);assert.equal(run('faintVoice'),true,'just above the limit keeps the hint (no flicker)');
sing(.3,.6);assert.equal(run('faintVoice'),false,'a clearly louder voice hides it within about half a second');
assert.doesNotMatch(status(),/Too quiet/);
assert.ok(run('faintVoiceMs')>1500&&run('faintVoiceMs')<2600,'time shown is counted for the flight log');
// A long silence forgets the old loudness: no flash when the voice returns.
begin();sing(.03,2);assert.equal(run('faintVoice'),true);
silent(4.2);assert.equal(run('faintVoice'),false,'no voice for 4 seconds hides the hint');
sing(.4,.3);assert.equal(run('faintVoice'),false,'and it does not flash when a loud voice comes back');
// A normal voice never sees it, including brief quiet tails of notes.
begin();for(let i=0;i<6;i++){sing(.4,.5);sing(.02,.08);silent(.2)}
assert.equal(run('faintVoiceMs'),0,'a normal voice with quiet note endings never shows the hint');
// Keyboard play and the time after the last note never show it.
begin();sing(.03,2);run('keyRatio=.5');frames(.1);
assert.doesNotMatch(status(),/Too quiet/,'not shown while playing with keys');
begin();run('gameTime=(pipeSchedule.at(-1).end??pipeSchedule.at(-1).t)+1');
sandbox.reading={hz:150,rms:.03};for(let i=0;i<90&&run('state')==='playing';i++){now+=1000/60;run(`gameLoop(${now})`)}
assert.equal(run('faintVoiceMs'),0,'not shown once the last note is over');
// The flight log says how long the hint was up.
begin();sing(.03,3);run('state="select";showScreen("select")');
assert.ok(run('lastFlightLog.faintHintMs')>1500,'flight log records the hint time');
console.log('PASS: faint voice shows the hint after a second, clears when louder without flicker, forgets after silence, never for a normal voice, keys or after the last note; time shown is logged.');
