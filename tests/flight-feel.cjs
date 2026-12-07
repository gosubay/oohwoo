// Smoothness of the bird's flight, written after the owner's 2026-12-07 playtest ("not smooth,
// wonky on note changes, no smooth transition into the glide"). Each block is one of the causes
// that was measured by replaying the Twinkle vocal recording through the real game loop.
// Synthetic input only: this proves the motion rules, not how live singing feels.
const assert=require('node:assert/strict');
const {gameHarness}=require('./game-harness.cjs');
const {run,sandbox}=gameHarness();
let now=1000;sandbox.performance={now:()=>now};
run('drawBackground=drawHitZone=drawBird=drawCoin=()=>{};guideVoice="Low";getBackingTrackTime=()=>null;');
// A pitch reading as the real reader reports it: frequency plus its own confidence.
sandbox.reading={hz:-1,confidence:0};
run(`detectPitch=()=>{pitchReading={...pitchReading,frequency:reading.hz,voiced:reading.hz>0,confidence:reading.confidence};return reading.hz}`);
const sing=(hz,confidence=.98)=>{sandbox.reading={hz,confidence}};
const silence=()=>{sandbox.reading={hz:-1,confidence:0}};
function begin(){
 run(`comfort=null;songPreferences.twinkle=0;startGame('twinkle');micEnabled=true;micReady=true;keyRatio=-1;touchHeld=false;
  pipeSchedule=[];noteJudgements=[];gameTime=0;lastTime=${now}`);
}
const track=[];
function frames(count,fps=60){
 for(let i=0;i<count;i++){now+=1000/fps;run(`gameLoop(${now})`);track.push({y:run('birdY'),vy:run('birdVY'),dt:1/fps})}
}
const hz=semitonesAboveDo=>run(`hzOf(songTonicMidi('twinkle')+songShift('twinkle')+${semitonesAboveDo})`);
// Largest change of on-screen speed between two frames, in px/s per frame.
function biggestSpeedChange(from=0){
 let worst=0;
 for(let i=Math.max(2,from);i<track.length;i++){
  const v1=(track[i].y-track[i-1].y)/track[i].dt,v0=(track[i-1].y-track[i-2].y)/track[i-1].dt;
  worst=Math.max(worst,Math.abs(v1-v0));
 }
 return worst;
}

for(const fps of [30,60,120,144]){
 const perFrame=run('BIRD_MAX_ACCEL')/fps+run('GRAVITY')/fps+1; // the most any rule may change the speed in a frame

 // 1. A stray two-frame blip in silence (990 Hz, low confidence) used to throw the bird 180 px up.
 begin();track.length=0;silence();frames(Math.round(fps*.4),fps);
 const beforeBlip=run('birdY'),speedBefore=run('birdVY');
 sing(990,.87);frames(Math.max(2,Math.round(fps/30)),fps);silence();frames(Math.round(fps*.2),fps);
 assert.ok(run('birdY')>=beforeBlip,`a short unclear blip does not lift the bird (${fps}fps)`);
 assert.ok(run('birdVY')>=speedBefore,'and the glide carries on');

 // 2. A clear first note is still trusted on its first frame; an unclear one within 50 ms.
 begin();silence();frames(3,fps);sing(hz(7));frames(1,fps);
 assert.ok(run('performance.now()-lastSingMs')<1,'clear attack counts at once');
 begin();silence();frames(3,fps);sing(hz(7),.87);frames(Math.ceil(fps*.05)+2,fps);
 assert.ok(run('performance.now()-lastSingMs')<1,'unclear but sustained voice counts after its 50ms check');

 // 3. A two-frame octave misread mid-note is ignored, at every frame rate.
 begin();sing(hz(4));frames(Math.round(fps*.5),fps);const held=run('birdY');
 sing(hz(16),.86);frames(Math.max(1,Math.round(fps/30)),fps);sing(hz(4));frames(Math.round(fps*.2),fps);
 assert.ok(Math.abs(run('birdY')-held)<1,'octave misread does not move the bird');

 // 4. Big leap up, then down: eased start, capped speed, no overshoot, no sudden speed change.
 begin();track.length=0;sing(hz(0));frames(Math.round(fps*.5),fps);
 const low=run('birdY');sing(hz(12));frames(Math.round(fps*.6),fps);const high=run('birdY');
 assert.ok(low-high>500,'octave leap covers the screen');
 assert.ok(track.every(f=>Math.abs(f.vy)<=run('BIRD_MAX_SPEED')+1e-6),'never faster than the speed cap');
 assert.ok(track.every(f=>f.y>=high-.5),'no overshoot at the top');
 sing(hz(0));frames(Math.round(fps*.6),fps);
 assert.ok(Math.abs(run('birdY')-low)<2,'returns to the same height');
 assert.ok(biggestSpeedChange()<=perFrame,`speed never jumps between frames on a leap (${fps}fps)`);

 // 5. Singing -> silence -> singing: the glide fades in, levels off, lands softly, and the next
 //    note bends the fall into a climb. Includes cutting the voice in the middle of a climb.
 begin();track.length=0;sing(hz(2));frames(Math.round(fps*.4),fps);sing(hz(11));frames(Math.round(fps*.06),fps);
 silence();frames(Math.round(fps*.15),fps);
 const glideStart=track.length;frames(Math.round(fps*.1),fps);
 assert.ok(track.at(-1).vy<60,'the glide begins gently: 100ms in, the bird is barely falling');
 frames(Math.round(fps*4),fps);
 assert.ok(track.slice(glideStart).every(f=>f.vy<=run('GLIDE_MAX_SPEED')+1e-6),'glide levels off at its top speed');
 assert.ok(run('PLAY_BOT-BIRD_R-birdY')<3,'the bird settles on the floor');
 const landing=track.slice(glideStart).filter(f=>run('PLAY_BOT-BIRD_R')-f.y<2);
 assert.ok(landing.every(f=>f.vy<40),'and touches down slowly');
 sing(hz(7));frames(Math.round(fps*.5),fps);
 assert.ok(biggestSpeedChange()<=perFrame,`no sudden speed change entering or leaving the glide (${fps}fps)`);
}

// 6. The pull onto a note line fades in and out; it never switches in one step.
begin();
run(`pipeSchedule=buildPipes([{t:0,end:60,midi:songTonicMidi('twinkle')+7,ratio:.57,phrase:1}]);gameTime=1;registerPhrase=1;registerOffset=0`);
let last=null,worst=0;
for(let cents=-200;cents<=200;cents+=1){
 run(`singingToRatio(hzOf(songTonicMidi('twinkle')+songShift('twinkle')+7+${cents/100}))`);
 const y=run('ratioToY(softAssistRatio(0,true))');
 if(last!==null){assert.ok(y<=last+1e-9,'higher voice never shows lower');worst=Math.max(worst,last-y)}
 last=y;
}
assert.ok(worst<1.6,`one cent of pitch moves the bird ${worst.toFixed(2)}px at most (it used to jump up to 90px at the 65-cent edge)`);
run(`singingToRatio(hzOf(songTonicMidi('twinkle')+songShift('twinkle')+7.25))`);
assert.equal(run('softAssistRatio(0,true)'),.57,'close to the note: exactly on the line');
run(`singingToRatio(hzOf(songTonicMidi('twinkle')+songShift('twinkle')+8.5))`);
assert.ok(Math.abs(run('softAssistRatio(0,true)-flightPitch.raw'))<1e-9,'clearly another note: shown where it is sung');
// When the next note takes over, the old pull lets go over several frames.
run(`singingToRatio(hzOf(songTonicMidi('twinkle')+songShift('twinkle')+6.6));softAssistRatio(0,true)`);
const pulled=run('assistPull');assert.ok(Math.abs(pulled)>.01);
run(`pipeSchedule=buildPipes([{t:0,end:60,midi:songTonicMidi('twinkle')+2,ratio:.14,phrase:1}]);
 singingToRatio(hzOf(songTonicMidi('twinkle')+songShift('twinkle')+6.6))`);
run('softAssistRatio(1/60)');
assert.ok(Math.abs(run('assistPull'))>Math.abs(pulled)*.6&&Math.abs(run('assistPull'))<Math.abs(pulled),'pull releases gradually at a note change');

console.log('PASS: blips and octave misreads ignored; clear attacks instant; leaps eased, speed-capped, no overshoot; glide fades in, levels off and lands softly; no sudden speed change at 30–144fps; note-line pull is continuous. Live feel review pending.');
