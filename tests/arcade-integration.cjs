// The same note can earn a catch, spend a shield or break a streak, never two of these.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
const {run,element} = gameHarness();
run(`
  getBackingTrackTime=()=>0;
  function startRefrain(view) {
    currentSong='jinglebells'; playMode='refrain'; micReady=micEnabled=true;
    songPreferences.jinglebells=0;
    comparison={view,motion:'B2',input:'voice',trace:[]};
    startGame(currentSong);
  }
  function phrase(notes) {
    const first=judgementFeedback.length;
    for (const [i,kind] of [...notes].entries()) {
      const {note,end}=noteJudgements[first+i];
      const pitch=kind==='-' ? null : note.midi+(kind==='+' ? 1.6 : 0);
      for (let t=note.t;t<end-1e-8;t+=.01) updateNoteJudgements(t,pitch);
      updateNoteJudgements(end,null);
    }
  }
`);
const shield=()=>element('shieldCount').textContent;
for (const view of ['C1','C2']) {
  run(`startRefrain('${view}'); phrase('-')`);
  assert.equal(run('score+combo'),0);
  assert.equal(shield(),'Ready','initial silence must not use a shield');
  run(`phrase('${view==='C1' ? '+' : '='}')`);
  assert.equal(run('combo'),1,'a non-gold catch also builds combo');
  if (view==='C1') assert.equal(run('noteJudgements[1].result.name'),'Good');
  const points=run('score');
  run("phrase('-')");
  assert.equal(run('noteJudgements[2].result.saved'),true);
  assert.equal(run('score'),points,'the shield awards no points');
  assert.equal(run('performanceSummary().hits'),1);
  assert.equal(run('combo'),1);
  assert.equal(shield(),'0/5');
  run("phrase('====')");
  assert.equal(shield(),'4/5');
  run("phrase('-')");
  assert.equal(run('combo'),0);
  assert.equal(shield(),'0/5','a second miss breaks the streak and interrupts charging');
  run("phrase('=====')");
  assert.equal(shield(),'Ready');
  run("phrase('-')");
  assert.equal(run('combo'),5);
  assert.equal(run('bestCombo'),5);
  assert.equal(run('noteJudgements.filter(e=>e.result?.saved).length'),2);
  assert.equal(run('judgementCounts.Miss'),4);
  assert.equal(run('judgementFeedback.length'),14);
  run(`startRefrain('${view}')`);
  assert.equal(shield(),'Ready');
  assert.equal(run('score+combo+bestCombo'),0);
}

// This 90-cent spike used to count as a Perfect, then block the next five
// notes in B because a one-frame overshoot became the new direction reference.
for (const view of ['B','C1','C2']) {
  run(`
    startRefrain('${view}');
    for(let ms=0;ms<21800;ms+=12) {
      const t=ms/1000,n=pipeSchedule.find(n=>n.t<=t&&t<n.end);
      updateNoteJudgements(t,n ? n.midi+(ms===5748 ? .90 : 0) : null);
    }
  `);
  assert.equal(run('performanceSummary().hits'),51,view);
  assert.equal(run('bestCombo'),51,view);
}
console.log('PASS: protected streaks, recharge, score accounting and a single sharp sample in the refrain.');
