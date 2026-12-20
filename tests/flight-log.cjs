// Version label and flight recorder: every sung run keeps one row per frame and is closed
// when the player leaves the game screen. The local server (tools/serve.py) is checked separately.
const assert=require('node:assert/strict');
const {gameHarness}=require('./game-harness.cjs');
const {run,sandbox,element,html}=gameHarness();
let now=1000;sandbox.performance={now:()=>now};
const posts=[];
sandbox.location={hostname:'localhost'};
sandbox.fetch=(url,options)=>{posts.push({url,options});return Promise.resolve({ok:true,status:200,text:async()=>'flight-test.json'})};
run('drawBackground=drawHitZone=drawBird=drawCoin=()=>{};getBackingTrackTime=()=>null;');

assert.match(run('GAME_BUILD'),/^\d{4}-\d{2}-\d{2}\.\d+$/,'build is a date plus a counter');
assert.equal(element('buildLabel').textContent,'Version '+run('GAME_BUILD'),'main menu shows the version');
assert.match(html,/id="buildLabel"/);assert.match(html,/id="btnFlightLog"/);assert.match(html,/id="btnFlightLogMain"/);

run(`comfort=null;songPreferences.twinkle=0;startGame('twinkle');micEnabled=true;micReady=true;keyRatio=-1;gameTime=0;lastTime=1000;
 detectPitch=()=>{const hz=gameTime>.5?hzOf(62):-1;pitchReading={...pitchReading,frequency:hz,voiced:hz>0,confidence:.97,rms:.02,reason:hz>0?'voiced':'quiet'};return hz}`);
assert.equal(run('flightLog.frames.length'),0);
for(let f=1;f<=90;f++){now=1000+f*1000/60;run(`gameLoop(${now})`)}
assert.equal(run('flightLog.frames.length'),90,'one row per frame');
const columns=run('FLIGHT_LOG_COLUMNS.length');
assert.ok(run(`flightLog.frames.every(row=>row.length===${columns})`),'every row has every column');
const row=name=>`flightLog.frames.at(-1)[FLIGHT_LOG_COLUMNS.indexOf('${name}')]`;
assert.ok(Math.abs(run(row('hz'))-run('+hzOf(62).toFixed(1)'))<.01,'records the sung pitch');
assert.equal(run(row('confidence')),.97);assert.equal(run(row('trusted')),1);assert.equal(run(row('singing')),1);
assert.equal(run(row('input')),1,'input is the microphone');assert.equal(run(row('guard')),0,'no overtone correction on a plain held note');
assert.equal(run(row('birdY')),run('+birdY.toFixed(1)'));
assert.equal(run(`flightLog.frames[5][FLIGHT_LOG_COLUMNS.indexOf('hz')]`),0,'silence is recorded as 0 Hz');
assert.equal(run(`flightLog.frames[5][FLIGHT_LOG_COLUMNS.indexOf('reader')]`),1,'with the reader\'s reason (quiet)');
// Pausing records nothing; leaving the game closes and sends the log once.
run('paused=true');now+=500;run(`gameLoop(${now})`);run('paused=false');
assert.equal(run('flightLog.frames.length'),90);
run('state="select";showScreen("select")');
assert.equal(run('flightLog'),null);
assert.equal(run('lastFlightLog.endedBy'),'left-early');
assert.equal(run('lastFlightLog.noteGrades'),undefined,'partial runs have no invented final grades');
assert.equal(run('lastFlightLog.build'),run('GAME_BUILD'));
assert.equal(run('lastFlightLog.song'),'twinkle');assert.equal(run('lastFlightLog.notes.length'),42);
assert.ok(run('lastFlightLog.frameMs.typical')>16&&run('lastFlightLog.frameMs.typical')<17.5);
assert.equal(posts.length,1);assert.equal(posts[0].url,'debug/flight-log');assert.equal(posts[0].options.method,'POST');
assert.equal(JSON.parse(posts[0].options.body).frames.length,90,'the whole run is sent to the local server');
assert.doesNotMatch(posts[0].options.body,/Float32Array|"audio"/,'numbers only, never sound');
run('showScreen("main")');assert.equal(posts.length,1,'sent once only');
// A finished song is labelled as such; a run of a few frames is not kept.
run(`startGame('twinkle');lastTime=${now}`);
for(let f=1;f<=40;f++){now+=1000/60;run(`gameLoop(${now})`)}
run('songComplete()');assert.equal(run('lastFlightLog.endedBy'),'song-complete');
assert.equal(run('lastFlightLog.noteGrades.length'),42);
assert.ok(run('lastFlightLog.noteGrades.every((g,i)=>g===noteJudgements[i].result.name)'),
  'full logs keep exact final grades in chart order');
assert.ok(run('Number.isFinite(lastFlightLog.score)&&typeof lastFlightLog.judgements.Miss==="number"'));
run(`startGame('twinkle');lastTime=${now}`);now+=16;run(`gameLoop(${now})`);
const kept=run('lastFlightLog.startedAt');run('state="select";showScreen("select")');
assert.equal(run('lastFlightLog.startedAt'),kept,'a run under half a second is dropped');assert.equal(posts.length,2);
// Away from this computer nothing is sent; the log waits for the Save button.
sandbox.location={hostname:'gosubay.github.io'};
run(`startGame('twinkle');lastTime=${now}`);for(let f=1;f<=40;f++){now+=1000/60;run(`gameLoop(${now})`)}
run('state="select";showScreen("select")');assert.equal(posts.length,2,'online: no upload anywhere');
assert.equal(run('lastFlightLog.frames.length'),40);
console.log('PASS: version label, one row per frame with pitch, confidence, trust and bird position, pause skipped, log closed and sent once on leaving, song-complete labelled, short runs dropped, nothing sent when online.');
