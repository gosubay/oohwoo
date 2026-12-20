// Synthetic MediaStream and AudioContexts exercising the real launch + sample + pause path.
const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');

async function main() {
  const {run,sandbox,handlers,element}=gameHarness();
  let now=1000, timer=0, requestCount=0, grant;
  const callbacks=new Map(), contexts=[], tracks=[];
  sandbox.console={log(){},warn(){},info(){}};
  sandbox.performance={now:()=>now};
  sandbox.setInterval=fn=>{callbacks.set(++timer,fn);return timer};
  sandbox.clearInterval=id=>callbacks.delete(id);
  function stream() {
    const events={};
    const track={readyState:'live',stops:0,stop(){this.stops++;this.readyState='ended'},
      addEventListener(event,fn){events[event]=fn},events};
    tracks.push(track);
    return {getTracks:()=>[track],getAudioTracks:()=>[track]};
  }
  sandbox.navigator.mediaDevices={getUserMedia(){
    requestCount++;
    return new Promise(resolve=>{grant=resolve});
  }};
  sandbox.window.AudioContext=class {
    constructor(){this.state='running';this.currentTime=0;this.sampleRate=48000;this.events={};contexts.push(this)}
    addEventListener(event,fn){this.events[event]=fn}
    createMediaStreamSource(){return {connect(){},disconnect(){}}}
    createAnalyser(){return {getFloatTimeDomainData(a){
      for(let i=0;i<a.length;i++)a[i]=.1*Math.sin(i*2*Math.PI*293.665/48000);
    }}}
    close(){this.state='closed';return Promise.resolve()}
  };
  run(`state='select';currentSong='twinkle';songPreferences.twinkle=0;
    drawBackground=drawHitZone=drawBird=drawCoin=playPreview=()=>{};
    let at=0, starts=0;
    getBackingTrackTime=()=>at;
    playBackingTrack=async()=>{starts++;backingCtx={state:'running',
      suspend(){this.state='suspended';return Promise.resolve()},
      resume(){this.state='running';return Promise.resolve()},close(){this.state='closed';return Promise.resolve()}}}
  `);
  const pending=run('launchCurrentSong(document.getElementById("btnPlaySong"))');
  await Promise.resolve();
  assert.equal(requestCount,1);
  assert.equal(run('starts'),0);
  run("state='main';showScreen('main')");
  grant(stream());
  assert.equal(await pending,false);
  await Promise.resolve();
  assert.equal(tracks[0].stops,1,'permission granted after leaving is released');
  assert.equal(run('micReady'),false);
  assert.equal(element('btnPlaySong').disabled,false);
  const wait=run("state='select';initMic()");
  await Promise.resolve();
  run('toggleMic()');
  grant(stream());
  assert.equal(await wait,false);
  assert.equal(tracks[1].stops,1);
  sandbox.navigator.mediaDevices.getUserMedia=async()=>{requestCount++;throw Error('denied')};
  assert.equal(await run('micEnabled=true;launchCurrentSong()'),false);
  assert.equal(run('starts'),0);
  assert.match(element('songInputStatus').textContent,/retry/i);
  assert.equal(await run('micEnabled=false;launchCurrentSong()'),true);
  assert.equal(requestCount,3,'explicit practice never requests capture');
  assert.equal(run('fallbackJudgementUsed'),true);
  run('quitSong()');
  sandbox.navigator.mediaDevices.getUserMedia=async()=>{requestCount++;return stream()};
  assert.equal(await run('micEnabled=true;launchCurrentSong()'),true);
  assert.equal(callbacks.size,1);
  const sample=Array.from(callbacks.values())[0];
  run(`pipeSchedule=buildPipes([{t:0,end:.5,midi:62,ratio:0,phrase:1}]);
    noteJudgements=[makeNoteJudgement(pipeSchedule[0])];judgementLastTime=0`);
  // No gameLoop calls at all. Fresh PCM with increasing audio times must still score.
  for (let i=1;i<=50;i++) {now+=10;contexts.at(-1).currentTime=i/100;run(`at=${i}/100`);sample()}
  assert.equal(run('judgementCounts.Perfect'),1);
  assert.equal(run('flightLog.frames.length'),0,'render count is independent');
  run("document.visibilityState='hidden'");
  for(const fn of handlers.visibilitychange)fn();
  assert.equal(run("paused && backingCtx.state==='suspended' && !micReady"),true);
  assert.equal(tracks.at(-1).stops,1);assert.equal(contexts.at(-1).state,'closed');
  assert.equal(callbacks.size,0);
  run("document.visibilityState='visible'");
  for(const fn of handlers.visibilitychange)fn();
  assert.equal(run('paused'),true,'does not silently resume');
  await run('toggleSongPause(false)');
  assert.equal(run('micReady && !paused'),true);
  assert.equal(callbacks.size,1);
  sample();
  assert.equal(run('latestVoice'),null,'stale callback cannot affect replacement');
  tracks.at(-1).events.mute();
  assert.equal(run('paused && !micReady'),true);
  await run('toggleSongPause(false)');
  tracks.at(-1).events.ended();
  assert.equal(run('paused && !micReady'),true);
  await run('toggleSongPause(false)');
  const interrupted=contexts.at(-1);interrupted.state='interrupted';interrupted.events.statechange();
  assert.equal(run('paused && !micReady'),true);
  await run('toggleSongPause(false)');
  const frozen=Array.from(callbacks.values())[0];frozen();now+=600;frozen();
  assert.equal(run('paused && !micReady'),true,'frozen live context pauses playback');
  await run('toggleSongPause(false)');
  run('toggleMic()');
  assert.equal(run('!micReady && !micEnabled && !audioCtx && !micStream'),true);
  assert.equal(callbacks.size,0);assert.ok(tracks.every(t=>t.stops===1));
  assert.ok(contexts.every(c=>c.state==='closed'));
  run('quitSong()');
  console.log('PASS: permission races, practice, independent audio sampling, stale callbacks, hidden, mute, end, interruption, freeze, resume and release.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
