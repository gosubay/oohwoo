// A quick score must not leak the first few attacks of the next verse into the fade.
const assert = require('node:assert/strict');
const { gameHarness } = require('./game-harness.cjs');
(async () => {
  const {run, sandbox} = gameHarness();
  for (const rate of [44100, 48000]) {
    sandbox.pianoContext = { sampleRate: rate, createBuffer(channels, frames, sampleRate) {
      const samples = new Float32Array(frames);
      return { sampleRate, getChannelData: () => samples };
    }};
    for (const key of run('Object.keys(CAROL_PRACTICE)')) {
      for (const mode of ['full', 'quick', 'full']) {
        run(`playMode='${mode}'`);
        const part = run(`songPlay('${key}')`);
        const buffer = await run(`loadSongBuffer('${key}',pianoContext)`);
        const samples = buffer.getChannelData(0);
        const last = part.notes.at(-1);
        const tail = Math.ceil(last.end * rate) + 1;
        assert.equal(buffer.sampleRate, rate);
        assert.ok(samples.subarray(Math.round(last.t * rate),tail).some(s=>Math.abs(s)>.01),
          `${key} ${mode} keeps its final attack`);
        assert.ok(samples.subarray(tail).every(s=>s===0), `${key} ${mode} fade has no new notes`);
        assert.equal(samples.length, Math.ceil(part.level.end*rate));
      }
    }
  }
  console.log('PASS: all six piano scores respect the selected ending at 44.1 and 48 kHz, including mode changes.');
})().catch(e => { console.error(e); process.exitCode = 1; });
