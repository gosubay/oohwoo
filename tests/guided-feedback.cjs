// Exercise B's visual and audio response without reading a microphone, waiting
// for the device clock, or changing the judge. Inject the judge's public result.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {run,element} = gameHarness();
run(`
  comparison={view:'B', input:'voice'};
  currentSong='jinglebells'; playMode='refrain'; micEnabled=true;
  startGame(currentSong);
  const audioEvents=[];
  backingCtx={state:'running',currentTime:0,destination:{},
    createOscillator(){
      return {frequency:{},connect(){},disconnect(){this.disconnected=true},
        start(t){audioEvents.push(this); this.startAt=t},stop(t){this.endAt=t}};
    },
    createGain(){return {connect(){},disconnect(){},gain:{
      setValueAtTime(){},linearRampToValueAtTime(v){peak=v},
      exponentialRampToValueAtTime(){}
    }}}
  };
  let peak;
  const index=10, active=pipeSchedule[index], target=active.midi+songShift(currentSong);
  const entry=noteJudgements[index];
  const g=entry.guided={progress:.5,matching:true,cents:115,caughtAt:null};
  for (const prev of noteJudgements.slice(0,index)) {
    prev.resolved=true; prev.result={name:'Miss'};
  }
  function show(offset,midi=target) {
    backingCtx.currentTime=gameTime=active.t+offset;
    updateComparison(gameTime,index,midi,.025,midi!=null);
  }
  birdY=ratioToY(active.ratio-.17);
  const initialY=birdY;
  show(.03);
`);
assert.ok(run('comparison.pull > 0 && comparison.pull <= .07'));
assert.equal(run('comparison.flight.progress'),.5);
assert.equal(run('audioEvents.length'),0);
run('show(.04,null)');
assert.equal(run('comparison.flight.on'),false,'stale match cannot maintain the hold');
assert.equal(run('comparison.flight.move'),0,'silence does not ask for a higher pitch');
run('g.matching=false;g.cents=280;show(.05,target+2.8)');
assert.match(element('compareAction').textContent,/lower/);
run('g.move=1;show(.06)');
assert.match(element('compareAction').textContent,/higher/);
run(`
  Object.assign(g,{matching:true,cents:115,move:0,progress:1,caughtAt:active.t+.14});
  entry.resolved=true; entry.result={name:'Good',assisted:true};
  show(.14); show(.14);
`);
assert.match(element('compareGrade').textContent,/Assisted/);
assert.equal(run('audioEvents.length'),1,'one catch, one sound');
assert.equal(run('comparison.flight.bursts.filter(b=>!b.small).length'),1);
assert.ok(run('audioEvents[0].frequency.value>MAX_FREQ && peak<PITCH_RMS_MIN'));
assert.ok(run('audioEvents[0].endAt-audioEvents[0].startAt<.135'));
assert.ok(run('flightBeads(active)>=6'));
run('g.cents=50;for(const t of [.16,.19,.22,.25,.28]) show(t,target+1.15)');
assert.match(element('compareAction').textContent,/little lower/,'coach raw pitch after stable offset');
run('show(.31);show(.33);show(.33)');
assert.match(element('compareAction').textContent,/Keep holding/);
assert.equal(run('audioEvents.length'),2,'sustained pitch collects more beads');
run('g.upgradedAt=active.t+.36; show(.36); show(.36)');
assert.equal(element('compareGrade').textContent,'Tuned!');
assert.equal(run('comparison.flight.bursts.filter(b=>b.tuned).length'),1);
assert.equal(run('audioEvents.length'),2,'tuning does not replay the catch');
run('paused=true;stopGuidedChime();guidedChime(comparison.flight,active,false)');
assert.ok(run('audioEvents.at(-1).disconnected'));
run('paused=false;show(.36);chimesEnabled=false;for(const t of [.48,.52,.56,.60,.63,.65]) show(t,target-1.20)');
assert.match(element('compareAction').textContent,/little higher/);
assert.equal(run('audioEvents.length'),2,'pause, resume and mute do not replay the hit');
run('chimesEnabled=true;g.matching=false;g.cents=Infinity;show(.95,null);show(.97,null)');
assert.equal(run('audioEvents.length'),2,'no trail sounds during silence');
assert.ok(run('score===0 && combo===0 && birdY===initialY'),'feedback never changes score or flight');
console.log('PASS: guided pull, live cues, single catch, sustained rewards, quiet chimes, pause and mute.');
