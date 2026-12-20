// Exercise the actual app's comparison views without opening an audio device.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');

(async () => {
  const {run,element,saved} = gameHarness({mode:'full'});
  const full = run("songPlay('jinglebells','full')");
  const excerpt = run("songPlay('jinglebells','refrain')");
  assert.equal(full.notes.length,97);
  assert.equal(excerpt.notes.length,51);
  assert.equal(excerpt.notes[0].t,2);
  assert.equal(excerpt.notes[26].t,11.6);
  assert.equal(excerpt.level.melodyEnd,21.2);
  assert.equal(excerpt.level.end,21.8);
  assert.equal(excerpt.phrases[0][0],0);
  assert.equal(excerpt.phrases.at(-1)[1],50);
  excerpt.notes.forEach((note,i) => {
    const src = full.notes[i+46];
    assert.equal(note.id,src.id);
    assert.equal(note.midi,src.midi);
    assert.ok(Math.abs(note.t+19.2-src.t)<1e-8 && Math.abs(note.end+19.2-src.end)<1e-8);
  });
  assert.equal(full.notes[46].t,21.2,'source data is never shifted');
  assert.equal(run("songPlay('twinkle','quick').notes.length"),42);
  assert.ok(run('comparisonPull(0,.04,40,.3)>0 && comparisonPull(0,1,-40,-.4)>=-.07'));
  assert.equal(run('comparisonPull(0,.05,100,.6)'),0);
  assert.equal(run('comparisonPull(0,.05,Infinity,.6)'),0);
  assert.ok(run('comparisonPull(.06,.05,Infinity,.5)<.06'),'the visual assist releases in silence');

  // Stub just device startup and canvas assets. Run every frame through the real
  // clock seam, input processing, renderer, scoring, completion and chooser.
  run(`
    let comparisonClock=0;
    getBackingTrackTime=()=>comparisonClock;
    drawBackground=drawCoin=drawBird=()=>{};
    launchCurrentSong=async()=>{startGame(currentSong); return true};
    scoringSelect.value='hybrid';controlMode='type';guideEnabled=false;
    currentSong='brotherjohn';micEnabled=false;
    showComparison();
  `);
  const settings = run('JSON.stringify([currentSong,playMode,controlMode,guideEnabled,scoringMode,micEnabled])');
  const stored = Array.from(saved);
  for (const [piece,count,points] of [['twinkle',42,88],['jinglebells',51,115]]) {
    for (const input of ['keys','voice','silence','wrong']) {
      let baseline;
      for (const view of ['A','B','D']) {
        await run(`
          comparisonClock=0;
          Object.assign(comparisonChoice,{piece:'${piece}',view:'${view}',input:'${input==='voice'?'voice':'practice'}'});
          startComparison();
        `);
        assert.equal(run("state==='playing' && scoringMode==='relaxed' && !usesCoinScoring()"),true);
        assert.equal(run('pipeSchedule.length'),count);
        assert.equal(run('flightLog'),null);
        assert.equal(run('score+bestCombo'),0);
        run(`
          micReady=micEnabled;
          detectPitch=()=>{
            const n=melodyNoteAt(comparisonClock);
            return micEnabled && n && n.t<=comparisonClock && comparisonClock<n.end ? hzOf(n.midi+songShift(currentSong)) : -1;
          };
          paused=true;gameLoop(1000);paused=false;
        `);
        assert.equal(run('gameTime'),0);
        const summary = run(`(() => {
          const end=songPlay().level.end, fps=${input==='keys'?60:30};
          for(let f=1;f<=Math.ceil(end*fps)+1 && state==='playing';f++){
            comparisonClock=f/fps;
            const n=melodyNoteAt(comparisonClock);
            const active=n && n.t<=comparisonClock && comparisonClock<n.end;
            keyRatio='${input}'==='keys' && active ? n.ratio :
              '${input}'==='wrong' && active ? pitchLane(n.midi-songTonicMidi(currentSong)+4) : -1;
            // A coincident bird or a held tap outside the pads cannot grant a hit.
            if('${input}'==='silence' && active){ birdY=ratioToY(n.ratio);touchHeld=true; }
            gameLoop(1000+f*1000/fps);
          }
          return JSON.stringify([score,bestCombo,noteJudgements.map(j=>j.result.name)]);
        })()`);
        if (baseline===undefined) baseline=summary;
        assert.equal(summary,baseline,'identical grades across renderers');
        const [score,best,grades] = JSON.parse(summary);
        const right = input==='voice'||input==='keys';
        assert.equal(score,right?points:0,piece+' '+view+' '+input);
        assert.equal(best,right?count:0);
        assert.ok(grades.every(g=>g===(right?'Perfect':'Miss')));
        assert.equal(run('state'),'compare');
        assert.equal(run('comparison'),null);
        assert.equal(run('JSON.stringify([currentSong,playMode,controlMode,guideEnabled,scoringMode,micEnabled])'),settings);
        assert.equal(run('flightLog'),null);
        assert.deepEqual(Array.from(saved),stored);
        assert.match(element('compareResult').textContent,new RegExp('/'+count+' notes'));
      }
    }
  }
  run('launchCurrentSong=async()=>false; comparisonChoice.input="voice"');
  await run('startComparison()');
  assert.equal(run('comparison'),null,'failed startup frees the chooser');
  assert.equal(run("state==='compare' && controlMode==='type' && playMode==='full'"),true);
  console.log('PASS: comparison excerpt, bounded assistance, 24 runs across three views, equal grades, no collision credit, saved settings unchanged, no flight logs, failed startup.');
})().catch(e=>{console.error(e);process.exitCode=1});
