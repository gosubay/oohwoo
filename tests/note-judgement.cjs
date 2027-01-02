const assert=require('node:assert/strict');
const {gameHarness}=require('./game-harness.cjs');
const {run,element}=gameHarness();
function grade(samples,end=1) {
  return run(`gradeNote({note:{t:0},end:${end},samples:${JSON.stringify(samples)}})`);
}
const sample=(a,b,error)=>({a,b,error});
// Pitch limits.
for(const [cents,expected] of [[0,'Perfect'],[35,'Perfect'],[36,'Great'],[65,'Great'],[66,'Good'],[90,'Good'],[91,'Miss'],[100,'Miss']])
  assert.equal(grade([sample(-.1,1.2,cents)]).name,expected);
for(const [cents,expected] of [[65,'Perfect'],[90,'Great'],[120,'Good'],[121,'Miss']])
  assert.equal(run(`gradeNote({note:{t:0},end:1,samples:[{a:0,b:1,error:${cents}}]},true).name`),expected);
// How much of the note has to be held: a share of what is left after the free way in (0.15 s of a 1 s note).
// Silence on both sides, so moving the note earlier or later cannot find more voice.
for(const [share,expected] of [[.66,'Perfect'],[.64,'Great'],[.51,'Great'],[.49,'Good'],[.36,'Good'],[.34,'Miss']])
  assert.equal(grade([sample(.4,.4+share*.85,0)]).name,expected,`held ${share}`);
// The way in is free: a slide or a consonant at the start costs nothing.
assert.equal(grade([sample(0,.15,300),sample(.15,1,0)]).name,'Perfect');
// Short notes are easier (Galvin, 2027-01-02), in steps with their length, but never a semitone wide.
for(const [length,cents,expected] of [[.3,36,'Great'],[.3,91,'Miss'],[.12,43,'Perfect'],[.12,45,'Great'],[.12,80,'Great'],[.12,95,'Good'],[.12,100,'Miss'],[.06,100,'Miss'],[.21,38,'Perfect'],[.21,41,'Great']])
  assert.equal(grade([sample(-.1,length+.2,cents)],length).name,expected,`${length} s, ${cents} cents off`);
assert.equal(grade([sample(.06,.06+.084*.4,0)],.12).name,'Perfect','a very short note needs less of it held');
assert.equal(grade([sample(.06,.06+.084*.19,0)],.12).name,'Miss','but not nothing');
assert.equal(run("comparison={view:'A'};const kept=noteGradesFor({note:{t:0},end:.1})===NOTE_GRADES;comparison=null;kept"),true,'the comparison flights keep their limits');
// Pitch first. A short note sung whole but 0.2 s late, or 0.1 s early, keeps its grade; later than that does not.
for(const [late,expected] of [[0,'Perfect'],[.1,'Perfect'],[.2,'Perfect'],[-.1,'Perfect'],[.45,'Miss'],[-.35,'Miss']])
  assert.equal(grade([sample(-.5,late,300),sample(late,late+.25,0),sample(late+.25,1,300)],.25).name,expected,`${late} s late`);
assert.equal(grade([sample(0,1,null)]).name,'Miss');
assert.equal(grade([]).name,'Miss');
assert.equal(grade([sample(0,.3,0),sample(.3,1,300)]).name,'Miss','mostly on the wrong pitch');
// Skipping a note is not paid for by singing the next one on the same pitch.
const pair=(samples,nextMidi)=>run(`noteJudgements=[{t:0,end:.4,midi:60},{t:.4,end:.8,midi:${nextMidi}}].map(n=>makeNoteJudgement(n,null));
  noteJudgements[0].samples=${JSON.stringify(samples)};gradeNote(noteJudgements[0]).name`);
assert.equal(pair([sample(-.1,.4,null),sample(.4,.6,0)],60),'Miss','silent, then the next note sung');
assert.equal(pair([sample(0,.08,0),sample(.08,.42,null),sample(.42,.6,0)],60),'Miss','a blip, then the next note sung');
assert.equal(pair([sample(0,.2,null),sample(.2,.6,0)],60),'Perfect','late and carried through');
assert.equal(pair([sample(0,.3,null),sample(.3,.34,0),sample(.34,.42,null),sample(.42,.6,0)],62),'Perfect','another pitch next: nothing to confuse it with');
// Timing is a grade of its own.
const offset=(late,length=.5)=>run(`noteJudgements=[];{const e={note:{t:0},end:${length},samples:[{a:-.1,b:${late},error:null},{a:${late},b:${late+length},error:0}].filter(s=>s.b>s.a)};e.result=gradeNote(e);noteOffset(e)}`);
assert.ok(Math.abs(offset(0))<.05);assert.ok(offset(.2)>=.1);assert.ok(offset(-.1)<=0);
function finish(grades,offsets,mode='strict') {
  return JSON.parse(run(`startGame('twinkle');scoringMode='${mode}';judgementCounts={Perfect:0,Great:0,Good:0,Miss:0};
    noteJudgements=${JSON.stringify(grades)}.map((name,i)=>{const o=${JSON.stringify(offsets)}[i%${offsets.length}];judgementCounts[name]++;
      const e={note:{t:0},end:.3,resolved:true,samples:[{a:o,b:.3+o,error:0}]};e.result=name==='Miss'?{name,offset:null}:{name,offset:0,cents:90};return e});
    JSON.stringify(performanceSummary())`));
}
const notes=(perfect,great,good=0,miss=0)=>[...Array(perfect).fill('Perfect'),...Array(great).fill('Great'),...Array(good).fill('Good'),...Array(miss).fill('Miss')];
assert.equal(finish(notes(42,0),[0]).rank,'SS');
assert.equal(finish(notes(37,5),[0]).rank,'SS','five Greats in 42 notes still make SS');
assert.equal(finish(notes(34,8),[0]).rank,'S');
assert.equal(finish(notes(41,0,0,1),[0]).rank,'S','a missed note rules SS out');
// One score out of 100: 75% pitch, 25% timing (Galvin, 2027-01-02).
assert.equal(finish(notes(42,0),[0]).final,100);
assert.equal(finish(notes(42,0),[.2]).final,87.5,'late all the way: perfect pitch, half the timing');
assert.equal(finish(notes(42,0),[.2]).rank,'A');
assert.ok(Math.abs(finish(notes(0,42),[0]).final-85)<1e-9);
assert.equal(finish(notes(5,0,0,37),[0]).final,75*5/42,'too little sung: nothing for timing');
assert.equal(finish(notes(42,0),[.2]).timing.side,'late');
assert.equal(finish(notes(42,0),[0],'relaxed').rank,'S','the easier judge stops at S');
assert.equal(finish(notes(5,0,0,37),[0]).timing,null,'too little sung to grade the timing');
for(const fps of [30,60,120,144]) {
  run(`startGame('twinkle');noteJudgements=[makeNoteJudgement({t:0,end:1,midi:60},null)];judgementLastTime=0;`);
  for(let f=1;f<=fps;f++) run(`gameTime=${f/fps};updateNoteJudgements(gameTime,60+songShift(currentSong));`);
  assert.equal(run('noteJudgements[0].result.name'),'Perfect');
  assert.equal(run('combo'),1);assert.equal(run('score'),1);
  run('updateNoteJudgements(2,60);');assert.equal(run('score'),1,'resolve once');
}
run(`startGame('twinkle');noteJudgements=[];`);
for(const [error,label,combo] of [[0,'Perfect',1],[50,'Great',2],[80,'Good',0],[200,'Miss',0]]) {
  run(`{const e=makeNoteJudgement({t:0,end:1},null);e.samples=[{a:0,b:1,error:${error}}];noteJudgements.push(e);resolveNoteJudgement(e);}`);
  assert.equal(run('noteJudgements.at(-1).result.name'),label);assert.equal(run('combo'),combo);
}
assert.equal(run('bestCombo'),2);assert.ok(Math.abs(run('performanceSummary().performance')-57.5)<1e-8);
{const r=JSON.parse(run('JSON.stringify(performanceSummary())'));assert.ok(Math.abs(r.final-(.75*57.5+.25*(r.timing?.points??0)))<1e-8);assert.equal(r.rank,run(`performanceRank(${Math.round(r.final)})`))}
run('songComplete()');assert.match(element('performanceReport').innerHTML,/Good 1 · Miss 1/);
assert.equal(run('judgementFeedback.length'),4);
run('startGame("twinkle")');assert.equal(run('bestCombo'),0);assert.equal(run('judgementFeedback.length'),0);
run(`noteJudgements=[makeNoteJudgement({t:0,end:1,midi:60},null)];judgementLastTime=0;gameTime=1;updateNoteJudgements(1,60+songShift(currentSong));updateNoteJudgements(1.25,null);`);
assert.equal(run('noteJudgements[0].result.name'),'Miss','stall cannot create a hold');
run(`startGame('twinkle');noteJudgements=[60,61].map(midi=>makeNoteJudgement({t:0,end:1,midi},null));judgementLastTime=0;`);
for(let f=1;f<=75;f++)run(`gameTime=${f/60};updateNoteJudgements(gameTime,60.5+songShift(currentSong));`);
assert.equal(run('noteJudgements[0].result.name'),'Great');
assert.equal(run('noteJudgements[1].result.name'),'Miss','one voice cannot score distinct overlapping pitches');
run(`startGame('twinkle');micEnabled=true;micReady=true;keyRatio=-1;touchHeld=false;
  pipeSchedule=buildPipes([{t:1,end:1.5,midi:60,ratio:0}]);
  noteJudgements=pipeSchedule.map(n=>makeNoteJudgement(n,null));judgementLastTime=.9;
  nextPipeIdx=0;gameTime=.9;lastTime=900;getBackingTrackTime=()=>null;
  singingToRatio=()=>0;registerOffset=0;detectPitch=()=>hzOf(60+songShift(currentSong));
  drawBackground=drawHitZone=drawBird=drawCoin=()=>{};`);
for(let f=1;f<=40;f++) run(`gameLoop(${900+f*1000/60});`);
assert.equal(run('judgementCounts.Perfect'),1);assert.equal(run('combo'),1);
console.log('PASS: pitch and hold limits, free way in, late and early notes, Timing grade, SS, FPS, combo, rank, reset, stalls and game-loop scoring.');
