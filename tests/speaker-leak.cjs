// Speaker leak (2027-01-02): the game's own music, heard by the microphone through the loudspeaker, must not
// score by itself and must not spoil a singer, and the cure must never remove an in-tune voice (the fault of
// the browser's echo cancelling, 2026-12-22). Made-up singers and a pretend phone; carols only, so no ffmpeg.
// The full table: node tools/mic-bench/leak-bench.cjs. Run with node tests/speaker-leak.cjs.
const assert = require('node:assert/strict');
const { micSound, playThrough } = require('../tools/mic-bench/leak-sim.cjs');
const { gameHarness } = require('./game-harness.cjs');
const play = (o, fix = true) => playThrough({ ...o, mic: micSound(o), fix });
const song = 'wewish';

// Headphones: nothing to take away, so every grade is exactly what it was.
for (const voice of ['low', 'high', 'steady']) {
  const before = play({ song, voice }, false), after = play({ song, voice });
  assert.deepEqual(after.grades, before.grades, `${voice} voice on headphones: grades must not change`);
  assert.equal(after.leak.onMs, 0, `${voice} voice on headphones: nothing may be taken away`);
}
// Speakers: close to headphones, for a low, a high and a machine-perfect voice, and for music louder than the voice.
for (const o of [{ voice: 'low' }, { voice: 'high' }, { voice: 'steady' }, { voice: 'low', music: 6 }, { voice: 'low', music: -12 }, { voice: 'low', browserRate: 44100 }]) {
  const headphones = play({ song, voice: o.voice }), speakers = play({ song, music: 0, ...o });
  if (!(o.music < 0)) assert.ok(speakers.leak.onMs > 15000, `${JSON.stringify(o)}: the leak was not recognised`);
  assert.ok(speakers.score >= headphones.score - 8, `${JSON.stringify(o)}: ${speakers.score.toFixed(0)} on speakers, ${headphones.score.toFixed(0)} on headphones`);
}
// Nobody sings: the piano used to sing nearly the whole carol by itself.
const silentBefore = play({ song, voice: null, music: 0 }, false), silent = play({ song, voice: null, music: 0 });
assert.ok(silentBefore.hits > silentBefore.total * .8, 'the bench must still show the fault with the cure off');
assert.ok(silent.hits <= silent.total * .15, `the piano alone hit ${silent.hits} of ${silent.total}`);
assert.ok(silent.leak.hintMs > 5000, 'and the player is told the game hears only music');
// A phone like Galvin's (log of 2027-01-02): its speaker turns its own loudness up and down and leaves much
// more behind. Silent Jingle Bells hit 82 of 97 notes on it. Silence must score next to nothing, singers keep theirs.
for (const tune of ['wewish', 'silentnight']) {
  const alone = play({ song: tune, voice: null, music: 0, room: 'android' });
  assert.ok(alone.hits <= alone.total * .2, `${tune}, a real phone's speaker, nobody sings: hit ${alone.hits} of ${alone.total}`);
}
for (const o of [{ voice: 'low', music: -7 }, { voice: 'low', music: 0 }, { voice: 'high', music: 0 }, { voice: 'steady', music: 0 }]) {
  const sung = play({ song, room: 'android', ...o }), best = play({ song, voice: o.voice, room: 'android' });
  assert.ok(sung.score >= best.score - 8, `a real phone's speaker ${JSON.stringify(o)}: ${sung.score.toFixed(0)}, headphones ${best.score.toFixed(0)}`);
}
// The sound skips, or the phone is moved: a singer must not notice. (Known limit: after a move with nobody
// singing, the piano scores again until the new place is learned, so that is not asserted here.)
for (const o of [{ moveAt: 12 }, { skipAt: 12 }]) {
  const sung = play({ song, music: 0, ...o });
  assert.ok(sung.score > 75, `${JSON.stringify(o)}: ${sung.score}`);
}
const skipped = play({ song, music: 0, voice: null, skipAt: 12 });
assert.ok(skipped.hits <= skipped.total * .25, `after a skip the piano alone hit ${skipped.hits}`);

// The stream reader: an unbroken stream out of "the last N samples", through complete silence and a clock
// that is now and then one step ahead.
const { run, sandbox } = gameHarness();
const sound = Float32Array.from({ length: 48000 }, (_, i) => i > 9000 && i < 24000 ? 0 : Math.sin(i * i * 1e-6));
let end = 0, early = 0;
sandbox.tap = { fftSize: 4096, getFloatTimeDomainData(out) { for (let i = 0; i < 4096; i++) out[i] = sound[end - 4096 + i] ?? 0; } };
sandbox.clock = { sampleRate: 48000, get currentTime() { return (end + early) / 48000; } };
run('var read = leakStream(tap, clock)');
let total = 0;
for (let i = 0; end < 47000; i++) {
  end += 128 * (3 + i % 5); early = i % 9 === 4 ? 128 : 0;
  const got = run('(() => { const r = read(); return [r.count, r.lost]; })()');
  if (i) total += got[0]; else total = end;
  assert.equal(got[1], false);
}
assert.equal(total, end, 'no sample lost or counted twice');
console.log(`PASS: headphones unchanged note for note; speakers within 8 points of headphones (low, high, steady, music louder and quieter, 44.1 kHz); piano alone ${silentBefore.hits} -> ${silent.hits} of ${silent.total}; recovers from a moved phone and a skip. Made-up singers only.`);
