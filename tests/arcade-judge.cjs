// Drive the live judges with timestamped observations. No microphone or logs.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {run} = gameHarness();
run(`
  getBackingTrackTime=()=>0;
  function begin(piece,view,practice=false) {
    currentSong=piece;
    playMode=piece==='twinkle' ? 'quick' : 'refrain';
    micReady=micEnabled=!practice;
    comparison={piece,view,input:practice?'practice':'voice',trace:[]};
    startGame(piece);
  }
  function play(piece,view,pitch,step=10,practice=false) {
    begin(piece,view,practice);
    const shift=songShift(piece), first=pipeSchedule[0].midi+shift;
    let i=0;
    for (let ms=0; i<pipeSchedule.length; ms+=step) {
      const t=ms/1000;
      while (t>=pipeSchedule[i]?.end) i++;
      const n=pipeSchedule[i];
      const midi=n && t>=n.t ? pitch(n.midi+shift,i,t-n.t,first,t) : null;
      updateNoteJudgements(t,midi,practice);
    }
    return {score, ...judgementCounts, offset:comparison.arcade.offset, combo};
  }
  function fixture(view, notes=[64], ms=500) {
    begin('jinglebells',view);
    pipeSchedule=notes.map((midi,i)=>({t:i*ms/1000,end:(i+1)*ms/1000,midi:midi-songShift(currentSong)}));
    noteJudgements=pipeSchedule.map(n=>makeNoteJudgement(n));
  }
  function sing(a,b,midi) {
    for (let ms=a;ms<=b;ms+=10) updateNoteJudgements(ms/1000,midi,!micEnabled);
  }
`);
const grades=()=>Array.from(run('noteJudgements.map(e=>e.result?.name)'));
for (const [piece,count] of [['twinkle',42],['jinglebells',51]]) {
  for (const view of ['C1','C2']) {
    const trial=(pitch,step=10,practice=false)=>run(`play('${piece}','${view}',${pitch},${step},${practice})`);
    const exact=trial('m=>m');
    assert.equal(exact.Perfect,count);
    assert.equal(exact.combo,count);
    assert.equal(run('noteJudgements.every(e=>e.result.arcade && e.result.gold)'),true);
    assert.equal(run('judgementFeedback.length'),count,'one resolution per event');
    assert.equal(trial('m=>m',1000/30).Perfect,count);
    const pads='(m,i)=>songTonicMidi(currentSong)+melodySemitones(pipeSchedule[i].ratio)+songShift(currentSong)';
    assert.equal(trial(pads,1000/60,true).score,exact.score);
    assert.equal(trial('()=>null').Miss,count);
    assert.equal(run('score'),0);
    assert.equal(run('comparison.arcade.locked'),false);
    assert.equal(trial('(m,i,age)=>age<.009 ? m : null').Miss,count,'a single reading cannot catch');
    assert.equal(trial('(m,i,age)=>age<.102 ? null : m').Perfect,count,'late syllables');
    trial('(m,i,t,first)=>first');
    assert.equal(run(`noteJudgements.every(e=>(e.result.name!=='Miss')===
      (e.note.midi===pipeSchedule[0].midi))`),true,'a held tone can score repeats only');
    for (const sign of [1,-1]) {
      const near=trial(`m=>m+${sign*1.6}`);
      assert.equal(near.Miss,0);
      if (view==='C1') assert.ok(near.score<exact.score && near.Good===count);
      const shifted=trial(`m=>m+${sign*4.5}`);
      assert.equal(shifted.offset,view==='C2' ? sign*4.5 : 0);
      assert.equal(shifted.score,view==='C2' ? exact.score : 0);
    }
    if (view==='C2') {
      const compressed=trial('(m,i,t,first)=>first+4+.56*(m-first)');
      assert.equal(compressed.Miss,0,'sung steps and leaps may be smaller than the chart');
      assert.ok(compressed.score<exact.score);
      assert.equal(compressed.offset,4,'do not chase individual notes');
      const reversed=trial('(m,i,t,first)=>first-(m-first)');
      assert.ok(reversed.score<exact.score/4,'the wrong direction cannot follow the tune');
      const recovery=trial('(m,i)=>i===0 ? m+4 : m');
      assert.equal(recovery.offset,0,'two consistent holds can correct a mistaken start');
      assert.equal(recovery.Perfect,count-1);
      assert.equal(trial('(m,i)=>i<8 ? null : m-3').Perfect,count-8,'start late in any key');
    }
    if (piece==='jinglebells') {
      assert.equal(trial('(m,i,t,f,clock)=>Math.abs(clock-5.748)<.001 ? m+.9 : m',12).Perfect,count,
        'one sharp reading before the Fa repeats cannot change the accepted direction');
    }
  }
}

for (const view of ['C1','C2']) {
  const begin=(notes=[64],ms=500)=>run(`fixture('${view}',${JSON.stringify(notes)},${ms})`);
  begin();
  const progress=run('sing(0,70,64); noteJudgements[0].guided.progress');
  assert.ok(progress>0 && progress<1);
  run('sing(80,110,null); sing(120,120,64)');
  assert.equal(run('noteJudgements[0].guided.progress'),progress,'a breath adds no time');
  run('sing(130,190,64); sing(200,500,null)');
  assert.deepEqual(grades(),['Perfect']);

  for (const interruption of ['resetArcadeEvidence()', 'updateNoteJudgements(.08,64,false,false)',
                              'updateNoteJudgements(.18,64)', 'sing(80,200,null)']) {
    begin();
    run(`{sing(0,70,64); ${interruption};
      const resumeTime=Math.round(judgementLastTime*1000)+10;
      sing(resumeTime,resumeTime+70,64); sing(resumeTime+80,500,null)}`);
    assert.deepEqual(grades(),['Miss'],'a pause, stale capture or long gap breaks a hold');
  }
  begin();
  run('sing(0,70,64); sing(0,70,64); for(let i=0;i<50;i++) updateNoteJudgements(.07,64); sing(80,500,null)');
  assert.deepEqual(grades(),['Miss'],'rewind and repeated timestamps cannot add credit');
  begin([64,64],150);
  run('sing(0,130,null); sing(140,150,64); sing(160,250,null); sing(260,290,64); sing(300,300,null)');
  assert.deepEqual(grades(),['Miss','Perfect'],'a boundary observation belongs only to the new syllable');
  begin([64],1200);
  run('sing(0,160,64); sing(170,1200,null)');
  assert.deepEqual(grades(),['Perfect'],'both catch long notes early');

  begin([64,67,65],300);
  run('sing(0,100,64); sing(110,590,null); sing(600,900,64)');
  assert.deepEqual(grades(),['Perfect','Miss','Great'],'a real breath releases the stale direction');
  begin([64,67,65],300);
  run('sing(0,100,64); sing(600,900,64)');
  assert.deepEqual(grades(),['Perfect','Miss','Miss'],'a stalled clock does not waive direction');

  begin([64,65,65,64],300);
  run('sing(0,290,64); sing(300,590,63)');
  assert.equal(run('noteJudgements[1].guided.move'),1,'a rising step asks for a higher pitch');
  run('sing(600,890,65); sing(900,1190,66)');
  assert.equal(run('noteJudgements[3].guided.move'),-1,'a falling step asks for a lower pitch');
  run('sing(1200,1200,null)');
  assert.deepEqual(grades(),['Perfect','Miss','Perfect','Miss']);
}
run(`fixture('C2',[64,67,65,65],300); sing(0,290,69); sing(300,590,72);
  resetArcadeEvidence(); sing(600,890,65); sing(900,1200,65)`);
assert.deepEqual(grades(),['Perfect','Perfect','Miss','Miss'],'the confirmed key survives pauses');
assert.equal(run('comparison.arcade.offset'),5);
run(`fixture('C2',[64,67,65],300); sing(0,290,69); resetArcadeEvidence();
  micEnabled=false; sing(300,590,67); sing(600,900,65)`);
assert.deepEqual(grades(),['Perfect','Perfect','Perfect'],'switching to pads resets pitch, preserving points');
assert.equal(run('comparison.arcade.offset'),0);

// Feed pitches through the real register and capture checks. In C2 an octave
// belongs to the locked key and cannot be subtracted a second time.
run(`
  let wall=0, stamp=0;
  performance={now:()=>wall};
  detectPitch=()=>{
    const frequency=hzOf(melodyNoteAt(wall/1000).midi+songShift(currentSong)+12);
    pitchReading={...pitchReading,frequency,audioTime:stamp,voiced:true,confidence:.99,rms:.1};
    return frequency;
  };
  function capture(view,freeze) {
    begin('jinglebells',view);
    for (wall=2000;wall<2590;wall+=10) {
      stamp=freeze && wall>=2040 && wall<2300 ? 2.04 : wall/1000;
      sampleVoice(wall/1000,.01);
    }
  }
`);
for (const view of ['C1','C2']) {
  run(`capture('${view}',false)`);
  assert.deepEqual(grades().slice(0,2),['Perfect','Perfect']);
  assert.equal(run('comparison.arcade.offset'),view==='C2' ? 12 : 0);
  run(`capture('${view}',true)`);
  assert.deepEqual(grades().slice(0,2),['Miss','Perfect'],'a frozen audio clock cannot complete a hold');
}
console.log('PASS: C1 and C2 exact, near, transposed, relative, silent, stale and isolated input, practice and recovery.');
