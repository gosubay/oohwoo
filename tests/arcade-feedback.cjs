// Feed the public judge state into the real HUD and canvas. No clock or mic.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');
for (const view of ['C1','C2']) {
  const {run,element} = gameHarness();
  const action = () => element('compareAction').textContent;
  const grade = element('compareGrade');
  run(`
    comparison={view:'${view}',input:'voice'};
    currentSong='jinglebells'; playMode='refrain'; micEnabled=true;
    startGame(currentSong);
    let birds=0, chimes=0;
    drawBird=()=>birds++;
    drawCoin=()=>{};
    guidedChime=()=>chimes++;
    const first=noteJudgements[0], target=first.note.midi+songShift(currentSong);
    const g=first.guided={progress:0,matching:false,cents:Infinity,caughtAt:null};
    function frame(t,midi=null,trusted=midi!=null){
      gameTime=t;
      const index=pipeSchedule.findIndex(n=>n.t<=t && n.end>t);
      updateComparison(t,index,midi,.02,trusted);
      drawComparison();
    }
    frame(first.note.t);
    const f=comparison.flight;
  `);
  assert.equal(run('birds'),1,'draw the bird in both arcade views');
  if (view==='C2') {
    assert.match(action(),/Start/);
    assert.match(element('compareNext').textContent,/Same/);
    run('Object.assign(comparison.arcade,{locked:true,offset:4})');
  }
  run(`
    const sung=target+(comparison.view==='C2' ? 4 : 1.25);
    Object.assign(g,{matching:true,progress:.5,cents:comparison.view==='C2' ? 0 : 125});
    frame(2.02,sung);
    frame(2.04,sung,false);
  `);
  assert.equal(run('f.on || f.move || f.progress'),0,'untrusted input cannot steer or collect');
  assert.match(action(),/holding/,'a brief dropout does not flicker between instructions');
  run(`
    g.progress=1;g.caughtAt=2.08;
    first.resolved=true;first.result={name:'Great',arcade:true,gold:false};
    frame(2.08,sung);frame(2.08,sung);
    for(let i=1;i<=7;i++)frame(2.08+i*.02,sung);
  `);
  assert.equal(run('chimes'),1,'one catch sound even with a repeated frame');
  assert.equal(grade.dataset.reward,'catch');
  assert.match(action(),/holding/,'no pitch correction after a valid arcade catch');
  run(`
    const second=noteJudgements[1];
    second.resolved=true;second.result={name:'Miss',arcade:true,saved:true};
    frame(second.end);
  `);
  assert.equal(grade.dataset.reward,'saved');
  assert.match(grade.textContent,/Shield/);
  assert.equal(run('f.bursts.filter(b=>b.saved).length'),1);
  assert.equal(run('chimes'),1,'a saved miss is not a catch');
  run(`
    const turn=noteJudgements[7];
    turn.guided={matching:false,progress:0,move:1,cents:20};
    frame(turn.note.t,sung);frame(turn.note.t+.03,sung);
  `);
  assert.equal(run('f.move'),0,'wait for a stable correction');
  run('frame(turn.note.t+.06,sung)');
  assert.match(action(),/higher/);
  if (view==='C2') {
    assert.match(element('compareNow').textContent,/Higher/);
    assert.match(element('compareNext').textContent,/Lower/);
  }
  run('frame(turn.note.t+.08,sung,false)');
  assert.equal(run('f.move'),0);
  run(`
    for (const n of noteJudgements.slice(2,-1)) {
      n.resolved=true;n.result={name:'Miss',arcade:true};
    }
    const final=noteJudgements.at(-1);
    final.resolved=true;final.result={name:'Perfect',gold:true,arcade:true};
    final.guided={caughtAt:final.end-.01};
    frame(final.end+.01);frame(final.end+.05);
  `);
  assert.match(grade.textContent,/Gold/,'final catch visible after its coin leaves');
  assert.equal(grade.dataset.reward,'gold');
  assert.equal(run('f.bursts.filter(b=>b.gold).length'),1);
  assert.equal(run('chimes'),2,'no backfill after a long stall');
  run('frame(final.end+1)');
  assert.match(grade.textContent,/Gold/,'the last result stays visible through the outro');
  assert.equal(run('score+combo'),0,'feedback never awards points');
  run(`
    comparison={view:'${view}',input:'practice'};micEnabled=false;
    startGame(currentSong);
    noteJudgements[0].guided={progress:.35,matching:true,cents:0,caughtAt:null};
    frame(2.08,target,false);
  `);
  assert.equal(run('comparison.flight.progress'),.35,'pads use the same judge progress');
  assert.match(action(),/Hold 3/);
  assert.equal(grade.dataset.reward,'','previous reward cleared on restart');
}
console.log('PASS: arcade bird, contour cues, dropout stability, gold, shield, final catches and pads.');
