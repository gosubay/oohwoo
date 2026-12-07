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
 // (2026-12-08: an exact octave is also what a misread looks like, so the overtone guard waits
 //  300 ms before believing it. Hence the longer wait here; the motion rules are unchanged.)
 const low=run('birdY');sing(hz(12));frames(Math.round(fps*.9),fps);const high=run('birdY');
 assert.ok(low-high>500,'octave leap covers the screen');
 assert.ok(track.every(f=>Math.abs(f.vy)<=run('BIRD_MAX_SPEED')+1e-6),'never faster than the speed cap');
 assert.ok(track.every(f=>f.y>=high-.5),'no overshoot at the top');
 sing(hz(0));frames(Math.round(fps*.9),fps);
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

// OVERTONE GUARD (2026-12-08). On the owner's real runs a quiet voice was read as 3 times its pitch
// (19 semitones up) for up to 155 ms at a time with high confidence, and as half its pitch at the
// ends of notes; the bird went floor to ceiling. tools/flight-replay.cjs replays those runs.
for(const fps of [60,200]){
 const hold=(semitones,ms,confidence=.96)=>{sing(hz(semitones),confidence);frames(Math.round(fps*ms/1000),fps)};
 // A held note read as its 3rd harmonic, in bursts with short gaps, exactly as recorded.
 begin();hold(2,300);const steady=run('birdY');let moved=0;
 const watch=(semitones,ms,confidence)=>{sing(hz(semitones),confidence);for(let i=0;i<Math.round(fps*ms/1000);i++){frames(1,fps);moved=Math.max(moved,Math.abs(run('birdY')-steady))}};
 watch(21,150);assert.equal(run('overtoneFold'),-19,'a reading 19 semitones up is read as the same note');
 silence();frames(Math.round(fps*.06),fps);watch(21,65);silence();frames(Math.round(fps*.06),fps);watch(21.3,60);
 assert.ok(moved<3,`the 3rd-harmonic misread does not move the bird (${moved.toFixed(1)}px at ${fps}fps)`);
 assert.ok(Math.abs(run('trackedMidi')-run(`songTonicMidi('twinkle')+songShift('twinkle')+2.3`))<.01,'and it is judged as the note being sung');
 // Half the pitch at the end of a note (a creak), 115 ms.
 begin();hold(7,300);const before=run('birdY');moved=0;
 for(const [s,ms] of [[-5,115],[7,100]]){sing(hz(s),.94);for(let i=0;i<Math.round(fps*ms/1000);i++){frames(1,fps);moved=Math.max(moved,Math.abs(run('birdY')-before))}}
 assert.ok(moved<3,`the half-pitch misread does not move the bird (${moved.toFixed(1)}px at ${fps}fps)`);
 // A real octave leap is still followed: believed after 300 ms.
 begin();hold(0,400);const floor=run('birdY');hold(12,280);
 assert.ok(Math.abs(run('birdY')-floor)<3,'a new octave is first treated as a possible misread');
 hold(12,500);assert.ok(floor-run('birdY')>500,'and followed once it has lasted');
 assert.equal(run('overtoneFold'),0);
 // A wrong first reading cannot hold the real note back: 30 ms at half pitch, then the true note.
 begin();silence();frames(3,fps);hold(-5,30,.95);hold(7,150);
 assert.equal(run('overtoneFold'),0,'a note believed for only 30ms gives way within 60ms');
 assert.ok(Math.abs(run('pitchRatioSmooth')-.57)<.01,'the bird is heading for the real note');
 // Where the song itself leaps an octave, the guard stands down and the leap is followed at once.
 begin();run(`pipeSchedule=buildPipes([{t:1,end:2,midi:songTonicMidi('twinkle'),ratio:0,phrase:1},{t:2.1,end:3,midi:songTonicMidi('twinkle')+12,ratio:1,phrase:1}]);resetOvertoneGuard();gameTime=1.2`);
 assert.equal(run('chartLeapTimes.length'),1);
 hold(0,400);hold(12,60);
 assert.equal(run('overtoneFold'),0,'a leap written in the song is not held back');
 assert.ok(run('pitchRatioSmooth')>.9,'and the bird follows it after the usual 25ms');
 // An unclear reading a third away must last 50 ms before it moves the bird (it used to move it at once).
 begin();hold(7,300);const calm=run('birdY');hold(11,20,.86);silence();frames(Math.round(fps*.12),fps);
 assert.ok(Math.abs(run('birdY')-calm)<2,'a 20ms unclear burst a third away is ignored');
 hold(11,120,.86);assert.ok(calm-run('birdY')>30,'the same reading is followed once it has lasted 50ms');
}

console.log('PASS: overtone misreads (x3, half) held on the sung note, real and written octave leaps still followed; blips and octave misreads ignored; clear attacks instant; leaps eased, speed-capped, no overshoot; glide fades in, levels off and lands softly; no sudden speed change at 30–144fps; note-line pull is continuous. Live feel review pending.');
