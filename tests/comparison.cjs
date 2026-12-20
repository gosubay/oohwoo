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
  assert.equal(run('comparisonChoice.motion'),'B1','original movement is the default');
  assert.equal(element('compareMotion').hidden,true);
  assert.equal(run("comparisonLabel({view:'B'})"),'B1');
  for (const [piece,count,points] of [['twinkle',42,88],['jinglebells',51,115]]) {
    for (const input of ['keys','voice','silence','wrong','silentMic','wrongPitch','nearPitch']) {
      const voice = ['voice','silentMic','wrongPitch','nearPitch'].includes(input);
      const detune = input==='nearPitch' ? 1.3 : input==='wrongPitch' ? 4 : 0;
      let baseline, guidedBaseline;
      for (const label of ['A','B1','B2','B3','D']) {
        const view = label[0];
        await run(`
          comparisonClock=0;
          Object.assign(comparisonChoice,{piece:'${piece}',view:'${view}',input:'${voice?'voice':'practice'}'});
          if (comparisonChoice.view==='B') comparisonChoice.motion='${label}';
          showComparison();
          startComparison();
        `);
        assert.equal(element('compareMotion').hidden,view!=='B');
        assert.equal(element('compareStart').textContent,'Play '+label);
        assert.equal(run('comparisonLabel(comparison)'),label);
        assert.equal(run("state==='playing' && scoringMode==='relaxed' && !usesCoinScoring()"),true);
        assert.equal(run('pipeSchedule.length'),count);
        assert.equal(run('flightLog'),null);
        assert.equal(run('score+bestCombo'),0);
        run(`
          micReady=micEnabled;
          detectPitch=()=>{
            const n=melodyNoteAt(comparisonClock);
            return micEnabled && ${input!=='silentMic'} && n && n.t<=comparisonClock && comparisonClock<n.end ?
              hzOf(n.midi+songShift(currentSong)+${detune}) : -1;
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
            if(${input==='silence'||input==='silentMic'} && active){ birdY=ratioToY(n.ratio);touchHeld=true; }
            gameLoop(1000+f*1000/fps);
          }
          return JSON.stringify([score,bestCombo,noteJudgements.map(j=>j.result.name)]);
        })()`);
        if (baseline===undefined) baseline=summary;
        if (view==='B') {
          if (guidedBaseline===undefined) guidedBaseline=summary;
          assert.equal(summary,guidedBaseline,'movement must not affect scoring');
        }
        const assisted = input==='nearPitch' && view==='B';
        if (!assisted) assert.equal(summary,baseline,'identical grades on the controls');
        const [score,best,grades] = JSON.parse(summary);
        const right = input==='voice'||input==='keys';
        assert.equal(score,right?points:assisted?points/2:0,piece+' '+view+' '+input);
        assert.equal(best,right||assisted?count:0);
        assert.ok(grades.every(g=>g===(right?'Perfect':assisted?'Good':'Miss')));
        assert.equal(run('noteJudgements.filter(e=>e.result.assisted).length'),assisted?count:0);
        assert.equal(run('state'),'compare');
        assert.equal(run('comparison'),null);
        assert.equal(run('JSON.stringify([currentSong,playMode,controlMode,guideEnabled,scoringMode,micEnabled])'),settings);
        assert.equal(run('flightLog'),null);
        assert.deepEqual(Array.from(saved),stored);
        const report = element('compareResult').textContent;
        assert.ok(report.includes(' · '+label+' · '+(voice?'Voice':'Practice')+' — '),report);
        assert.equal(element('compareStart').textContent,'Play '+label,'repeat the selected flight');
        assert.match(report,new RegExp('/'+count+' notes'));
        if (voice && view==='B') assert.ok(report.endsWith((assisted ? count : 0)+' assisted · 0 tuned'));
        else assert.doesNotMatch(report,/assisted|tuned/);
      }
    }
  }
  run('launchCurrentSong=async()=>false; comparisonChoice.input="voice"');
  await run('startComparison()');
  assert.equal(run('comparison'),null,'failed startup frees the chooser');
  assert.equal(run("state==='compare' && controlMode==='type' && playMode==='full'"),true);
  console.log('PASS: 70 runs including B1/B2/B3, identical guided scores, correct labels, unchanged settings, no flight logs, failed startup.');
})().catch(e=>{console.error(e);process.exitCode=1});
