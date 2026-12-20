// Releasing a fast descent should bleed off speed, just like releasing a climb.
// Exercise the real motion branch without any pitch-detector assumptions.
const assert = require('node:assert/strict');
const { gameHarness } = require('./game-harness.cjs');
for (const fps of [30, 60, 120, 144, 200]) {
  const { run, sandbox } = gameHarness();
  let now = 1000;
  sandbox.performance = { now: () => now };
  run(`drawBackground=drawHitZone=drawBird=drawCoin=()=>{};
    getBackingTrackTime=()=>null; startGame('twinkle'); gameTime=0; lastTime=1000;
    micEnabled=false; keyRatio=-1; touchHeld=false;
    birdY=PLAY_TOP+BIRD_R+60; birdVY=1687`);
  const limit = run('GLIDE_MAX_SPEED');
  const frameChange = run('BIRD_MAX_ACCEL') / fps;
  let previous = run('birdVY');
  for (let frame = 0; frame < fps * 4; frame++) {
    now += 1000 / fps;
    run(`gameLoop(${now})`);
    const speed = run('birdVY');
    assert.ok(Math.abs(previous-speed) <= frameChange+1e-6,
      `release at ${fps} fps, frame ${frame} changed ${previous} to ${speed}`);
    assert.ok(speed >= 0, 'no rebound');
    if (frame >= fps*.1) assert.ok(speed <= limit, 'settles to glide speed');
    previous = speed;
  }
  assert.ok(run('PLAY_BOT-BIRD_R-birdY') < 3, 'lands softly');
}
console.log('PASS: continuous release of a fast descent through the real game loop at 30–200 fps.');
