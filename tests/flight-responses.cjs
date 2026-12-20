// Simulated pitch readings and display clocks. Measure the bird actually drawn
// in Guided Flight, including its visual attraction to the current note.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {run} = gameHarness();
run(`
  let wall, inputMidi, confidence;
  getBackingTrackTime = () => wall / 1000;
  performance = {now: () => wall};
  drawBackground = drawCoin = drawBird = drawHitZone = () => {};
  detectPitch = () => {
    const frequency = inputMidi === null ? -1 : hzOf(inputMidi);
    pitchReading = {...pitchReading, audioTime:wall/1000, frequency,
      voiced:frequency>0, confidence, rms:.12};
    return frequency;
  };
  function begin(motion, voice=true, view='B') {
    wall=4100;
    comparison=view ? {view,motion,input:voice?'voice':'practice',trace:[]} : null;
    currentSong='jinglebells'; playMode='refrain'; songPreferences.jinglebells=0;
    micReady=micEnabled=voice; keyRatio=-1;
    startGame(currentSong);
    voiceTimer=1; // drive sampleVoice separately, as on a live input stream
  }
  function hear(ms,midi,quality=.99) {
    wall=ms; inputMidi=midi; confidence=quality;
    sampleVoice(ms/1000,0);
  }
  function frame(ms) {
    wall=ms; gameLoop(wall);
    return comparison?.flight?.y ?? birdY;
  }
  function refrain(motion,fps,voice,view='B') {
    begin(motion,voice,view);
    const notes=pipeSchedule.slice(6,9), ys=notes.map(n=>guidedY(n.ratio));
    const path=[], times=[], trust=[];
    let capture=4112;
    for (let i=0; i<1.3*fps; i++) {
      const t=4100+i*1000/fps;
      if (voice) {
        while (capture<=t) {
          hear(capture,melodyNoteAt(capture/1000).midi);
          trust.push(latestVoice.pitchTrusted);
          capture+=12;
        }
      } else keyRatio=melodyNoteAt(t/1000).ratio;
      const y=frame(t);
      path.push(y);
      for (let j=1;j<=2;j++) {
        const elapsed=t-notes[j].t*1000;
        if (elapsed>=0 && times[j-1]==null &&
            Math.abs(y-ys[j])<=.1*Math.abs(ys[j-1]-ys[j])) times[j-1]=elapsed;
      }
    }
    return {path,times,ys,result:JSON.stringify([score,bestCombo,trust,
      noteJudgements.map(j=>[j.result,j.guided?.caughtAt])])};
  }
`);
for (const fps of [30,60,120,144]) {
  for (const voice of [true,false]) {
    const trial = motion => run(`refrain('${motion}',${fps},${voice})`);
    const original = trial('B1'), arcade = trial('B2'), direct = trial('B3');
    const frameMs = 1000/fps;
    const confirmation = voice ? 36 : 0; // first 12 ms poll at or after the 25 ms guard
    for (const fast of [arcade,direct]) {
      assert.equal(fast.result,original.result,'same trusted readings, score, combo and catches');
      assert.ok(Math.min(...fast.path)>=fast.ys[1]-1e-6,'no overshoot above Sol');
      assert.ok(fast.times[1]>=confirmation-1e-6,'a large jump still requires confirmation');
    }
    for (const [i,delay] of [0,confirmation].entries()) {
      assert.ok(direct.times[i]<=delay+frameMs+1e-6,'Direct arrives on the first trusted frame');
      const move = arcade.times[i]-delay;
      assert.ok(move>=30 && move<=80 && move>direct.times[i]-delay,'Arcade eases into the new pitch');
      if (fps===60) assert.ok(move>=50 && arcade.times[i]<=120);
    }
  }
}

// No carry-over from a previous quick run or a remembered B selection.
assert.deepEqual(run("refrain(undefined,60,true)"),run("refrain('B1',60,true)"));
for (const view of ["'A'","'D'",'null']) {
  assert.deepEqual(run(`refrain('B3',60,false,${view})`),run(`refrain('B1',60,false,${view})`));
}

for (const motion of ['B2','B3']) {
  run(`begin('${motion}');
    for(let ms=4100;ms<=4508;ms+=12) { hear(ms,65.3); frame(ms); }`);
  assert.ok(run('comparison.pull<-.05'),'a matching sharp voice still gets visual assistance');
  for (let ms=4520;ms<=4688;ms+=12) {
    assert.ok(run(`hear(${ms},64); frame(${ms})<=guidedY(.29)+1e-6`),'the pull cannot coast past Mi');
  }

  run(`begin('${motion}');
    for(let ms=4100;ms<=4508;ms+=12) { hear(ms,64); frame(ms); }`);
  const settled = run('comparison.flight.y');
  run('hear(4520,60,.78); frame(4520)');
  assert.equal(run('latestVoice.pitchTrusted'),false);
  assert.ok(Math.abs(run('frame(4610)')-settled)<.01,'no movement to an unconfirmed or stale pitch');
  assert.ok(run('frame(4700)')>settled,'silence starts a downward glide');
  run('paused=true; stopVoiceSampling()');
  const frozen = run('comparison.flight.y');
  assert.equal(run('frame(5000)'),frozen);
  run(`begin('${motion}',false)`);
  assert.ok(run('flightRatioFiltered===null && birdVY===0 && !comparison.flight && !paused'));
  run('keyRatio=.71; frame(4100); frame(4117)');
  const high = run('birdY');
  run('keyRatio=.14; frame(4134)');
  const low = run('birdY');
  assert.ok(low>high,'a key reversal turns on the first frame');
  run('keyRatio=-1;frame(4151)');
  assert.ok(run('birdY')>=low && run('birdY')-low<1,'no dive into the floor on release');
}
function wobble(motion) {
  return run(`begin('${motion}');
    (() => {
      const visible=[];
      for(let ms=4100;ms<=4676;ms+=12) {
        hear(ms,67+.12*Math.sin(ms/1000*Math.PI*12));
        const y=frame(ms);
        if (ms>=4300) visible.push(y);
      }
      return Math.max(...visible)-Math.min(...visible);
    })()`);
}
const smoothed = wobble('B2'), raw = wobble('B3');
assert.ok(smoothed>raw*.5 && smoothed<raw*.85,'Arcade softens a 6 Hz wobble without locking the bird');
console.log('PASS: B1-B3 scripted flight at 30-144 fps, trusted voice and practice timing, grades, pause, reset and glide.');
