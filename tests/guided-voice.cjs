// Synthetic mic readings only. Exercise the live judgement, never a copied formula.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {run} = gameHarness();
run(`
  currentSong='jinglebells'; playMode='refrain'; songPreferences.jinglebells=0;
  getBackingTrackTime=()=>0;
  function begin(notes=[64], ms=500, view='B') {
    micReady=micEnabled=true;
    comparison={piece:currentSong,view,input:'voice',trace:[]};
    startGame(currentSong);
    pipeSchedule=notes.map((n,i)=>({
      t:i*ms/1000, end:(i+1)*ms/1000, midi:n.midi??n, phrase:n.phrase??1
    }));
    noteJudgements=pipeSchedule.map(n=>makeNoteJudgement(n));
    birdY=0; // intentionally nowhere near the target
  }
  function sing(from,to,midi) {
    for (let ms=from;ms<=to;ms+=10) updateNoteJudgements(ms/1000,midi);
  }
`);
const grades = () => Array.from(run('noteJudgements.map(e=>e.result.name)'));

// Holds fill at capture time, independent of the frame clock. A short breath
// doesn't erase progress or count as voice. A catch persists through release.
run('begin(); sing(0,60,65.3)');
const partial = run('noteJudgements[0].guided.progress');
assert.ok(partial>0 && partial<1);
assert.equal(run('score'),0);
run('sing(70,110,null)');
assert.equal(run('noteJudgements[0].guided.progress'),partial);
run('sing(120,180,65.3)');
assert.equal(run('gameTime'),0);
assert.equal(run('score'),.5);
assert.equal(run('combo'),1);
assert.equal(run('noteJudgements[0].guided.progress'),1);
assert.equal(run('noteJudgements[0].guided.caughtAt'),.17);
assert.equal(run('noteJudgements[0].result.assisted'),true);
assert.equal(run('judgementFeedback[0].text'),'Assisted!');
assert.equal(run('judgementFeedback[0].t'),.17);
run('sing(190,220,68)');
assert.equal(run('noteJudgements[0].guided.matching'),false);
run('sing(230,310,64)');
assert.equal(run('noteJudgements[0].guided.matching'),true);
run('sing(320,500,null); resolveNoteJudgement(noteJudgements[0])');
assert.equal(run('judgementFeedback.length'),1);
assert.equal(run('score'),.5);
assert.deepEqual(grades(),['Good']);

// The tenth catch has the 2x multiplier. Cleaning up a helped note upgrades
// that one result without a new hit, combo increment or second catch event.
run('begin(Array(10).fill(64)); sing(0,4490,64); sing(4500,4650,65.3)');
assert.equal(run('score'),10);
assert.equal(run('judgementCounts.Good'),1);
run('sing(4660,4770,64.65); for(let i=0;i<50;i++) updateNoteJudgements(4.77,64)');
assert.equal(run('score'),10,'repeated timestamps do not extend a hold');
run('sing(4780,5000,64)');
assert.equal(run('score'),10.6);
assert.equal(run('scoreDisplay.textContent'),'10.6');
assert.equal(run('combo'),10);
assert.equal(run('bestCombo'),10);
assert.equal(run('performanceSummary().hits'),10);
assert.equal(run('judgementCounts.Good'),0);
assert.equal(run('judgementCounts.Great'),1);
assert.equal(run('judgementFeedback.length'),10);
assert.equal(run('judgementFeedback.at(-1).text'),'Tuned!');
assert.equal(run('noteJudgements[9].guided.upgradedAt'),4.78);
assert.equal(run('noteJudgements[9].guided.assisted'),false);
assert.equal(run('noteJudgements[9].result.assisted'),false);

for (const gap of ['sing(250,250,null)','sing(250,250,65)','updateNoteJudgements(.25,64,false,false)','']) {
  const resume = gap ? 260 : 320;
  run(`begin(); sing(0,150,65.3); sing(160,240,64); ${gap}; sing(${resume},${resume+90},64); sing(${resume+100},500,null)`);
  assert.deepEqual(grades(),['Good'],'an interruption resets continuous tuning');
  assert.equal(run('score'),.5);
}
run('begin([64],800); sing(0,200,65.3); sing(210,450,null); sing(460,800,64)');
assert.deepEqual(grades(),['Great'],'a new continuous hold after a breath can still tune a long note');
for (const view of ['A','D']) {
  run(`begin([64],500,'${view}'); sing(0,150,65.3); sing(160,300,64)`);
  assert.equal(run('score'),0,'non-guided views still judge at the end');
  assert.equal(run('noteJudgements[0].guided'),undefined);
}

// A late arrival after an uncertain transition can still catch the note.
for (const view of ['A','B','D']) {
  run(`begin([64],500,'${view}'); sing(0,340,60); sing(350,490,64); sing(500,500,null)`);
  assert.deepEqual(grades(),[view==='B'?'Perfect':'Great']);
}
run('begin(); sing(0,60,64); sing(190,250,64); sing(260,500,null)');
assert.deepEqual(grades(),['Miss'],'a capture stall breaks a hold');
run('begin(); sing(0,60,64); sing(0,60,64); sing(70,500,null)');
assert.deepEqual(grades(),['Miss'],'rewinding the song clock cannot repeat credit');
run('begin(); sing(0,60,64); updateNoteJudgements(.07,64,false,false); sing(80,140,64); sing(150,500,null)');
assert.deepEqual(grades(),['Miss'],'untrusted samples break a hold');
run('begin(); sing(0,60,64); micEnabled=false; updateNoteJudgements(.07,null,true); sing(80,500,65.3)');
assert.deepEqual(grades(),['Miss'],'switching to practice removes guided assistance');

// A drone may sustain a repeated note. It must move for a changing melody,
// even between adjacent semitones or over another repeat of a changed note.
run('begin([64,64,65,65,64,62,67]); sing(0,3500,64.5)');
assert.deepEqual(grades(),['Perfect','Perfect','Miss','Miss','Perfect','Miss','Miss']);
assert.equal(run('noteJudgements[2].guided.move'),1);
assert.equal(run('comparison.guidance.phrase.shift'),null);
run('begin([64,65]); sing(0,990,65); sing(1000,1000,null)');
assert.deepEqual(grades(),['Good','Miss'],'an unchanged drone cannot follow a semitone, even if it lands on target');
for (const sign of [-1,1]) {
  run(`begin([64,64+${sign}]); sing(0,490,64+${sign*1.3}); sing(500,1000,64+${sign})`);
  assert.deepEqual(grades(),['Good','Perfect'],'moving back to the center after an overshoot is real singing');
  run(`begin([64,64,65,67,62,{midi:64,phrase:2}]);
    pipeSchedule.forEach((n,i)=>sing(i*500,i*500+490,n.midi+${sign*1.8}));
    sing(3000,3000,null)`);
  assert.deepEqual(grades(),['Miss','Miss','Good','Good','Good','Miss'],
    'a consistent pitch offset needs different notes and expires at a phrase boundary');
  run(`begin([64,65,67]); pipeSchedule.forEach((n,i)=>sing(i*500,i*500+490,n.midi+${sign*2.2}));
    sing(1500,1500,null)`);
  assert.deepEqual(grades(),['Miss','Miss','Miss'],'no unbounded pitch correction');
}
run('begin([64,65,67]); sing(0,490,65.8); sing(500,990,63.2); sing(1000,1500,68.8)');
assert.deepEqual(grades(),['Miss','Miss','Miss'],'unrelated deviations cannot establish an offset');
run('begin([64,64],150); sing(0,40,64); sing(50,230,null); sing(240,290,65.45); sing(300,300,null)');
assert.deepEqual(grades(),['Miss','Good'],'50 ms on a quick note, including the assistance boundary');

// Feed the real mic sampling path. A frozen audio buffer cannot extend a
// clean hold just because the song clock and display frames keep moving.
run(`
  let wall=0;
  performance={now:()=>wall};
  begin([64],1000);
  pipeSchedule[0].ratio=pitchLane(4);
  detectPitch=()=>{
    const frequency=hzOf(wall<=200?65.3:64);
    const audioTime=wall>=290 && wall<=520 ? .29 : wall/1000;
    pitchReading={...pitchReading,frequency,audioTime,voiced:true,confidence:.99,rms:.1};
    return frequency;
  };
  for (;wall<=650;wall+=10) sampleVoice(wall/1000,.01);
`);
assert.equal(run('score'),.5,'a frozen capture breaks the clean hold');
run('for (;wall<=1000;wall+=10) sampleVoice(wall/1000,.01)');
assert.equal(run('score'),.8);
assert.equal(run('noteJudgements[0].guided.upgradedAt'),.66);
assert.equal(run('judgementFeedback.length'),1);
console.log('PASS: assisted catches and single upgrades, mic gaps, timing, practice switch, drone rejection and bounded phrase assistance.');
