// Speaker-leak bench, the simulation: builds what a phone's microphone would hear (a singer, the game's own
// music coming out of the loudspeaker, room noise) and plays it through the game's real listening and
// judging code, on a pretend clock so a whole song takes seconds. Used by leak-bench.cjs (the table anybody
// can run) and tests/speaker-leak.cjs. Nothing here is a real person or a real phone.
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { gameHarness } = require('../../tests/game-harness.cjs');
const ROOT = path.resolve(__dirname, '../..'), RATE = 48000;
const CAROLS = ['jinglebells', 'deckthehalls', 'silentnight', 'wewish', 'joytotheworld', 'firstnoel'];

function random(seed) { // small repeatable generator, so every run of the bench is the same
  let s = seed >>> 0 || 1;
  const next = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  next.normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  return next;
}
function decode(file, channels) { // needs ffmpeg
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(ROOT, file), '-ac', String(channels), '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  if (channels === 1) return [all];
  const n = all.length >> 1, left = new Float32Array(n), right = new Float32Array(n);
  for (let i = 0; i < n; i++) { left[i] = all[2 * i]; right[i] = all[2 * i + 1]; }
  return [left, right];
}
const rmsOf = (x, spans) => {
  let sum = 0, count = 0;
  for (const [a, b] of spans) for (let i = Math.max(0, Math.round(a * RATE)); i < Math.min(x.length, Math.round(b * RATE)); i++) { sum += x[i] * x[i]; count++; }
  return Math.sqrt(sum / Math.max(1, count));
};
function highpass(x, hz) { // second order
  const w = 2 * Math.PI * hz / RATE, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2, a0 = 1 + a, y = new Float32Array(x.length);
  const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - a) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
// Where the loudspeaker is. tail: how much of the sound arrives as room echo, in dB under the direct sound.
// other: how loud the second (stereo) speaker is. low: what the small speaker cannot play. bend: overdriven
// speaker, which adds tones that are not in the music.
const ROOMS = {
  phone: { low: 350, bend: .5, other: .4, otherDelay: .0004, tail: -16, echo: .30 },
  strained: { low: 450, bend: 1.5, other: .6, otherDelay: .0004, tail: -13, echo: .35 }, // a cheap phone at full volume
  desk: { low: 120, bend: .2, other: .9, otherDelay: .0011, tail: -5, echo: .40 },
  android: { low: 350, bend: 1.5, squash: .7, wobble: .05, other: .4, otherDelay: .0004, tail: -12, echo: .35 }, // fitted to Galvin's phone, 2027-01-02
  plain: { low: 0, bend: 0, other: 1, otherDelay: 0, tail: null, echo: 0 }, // the 2026-12-22 bench: a quiet late copy
};
function squash(x, strength) { // the phone's own loudness booster: quiet parts up, loud parts down, moment by moment
  const y = new Float32Array(x.length), up = 1 - Math.exp(-1 / (.003 * RATE)), down = 1 - Math.exp(-1 / (.08 * RATE));
  let peak = 1e-9, level = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]) / peak; level += (v - level) * (v > level ? up : down); y[i] = x[i] * (level + .01) ** -strength; }
  return y;
}
function speakerToMic(channels, roomName, delay, seed, change = {}) {
  const room = { ...ROOMS[roomName], ...change }, rand = random(seed), out = new Float32Array(channels[0].length + RATE);
  const sources = channels.length === 1 ? [[channels[0], 1 + room.other, 0]] : [[channels[1], 1, 0], [channels[0], room.other, room.otherDelay]];
  if (roomName === 'plain' && channels.length === 2) for (const s of sources) s[1] = .5;
  for (const [source, gain, extra] of sources) {
    let x = room.low ? highpass(source, room.low) : source;
    if (room.squash) x = squash(x, room.squash);
    if (room.bend) {
      let peak = 1e-9; for (const v of x) peak = Math.max(peak, Math.abs(v));
      const k = room.bend / peak; x = x.map(v => (Math.tanh(k * v + .15 * k * k * v * v)) / k);
    }
    const taps = [[delay + extra, gain]];
    if (room.tail !== null) {
      const count = 90, energy = gain * 10 ** (room.tail / 20), times = Array.from({ length: count }, (_, i) => .002 + room.echo * (i + rand()) / count);
      const sizes = times.map(t => 10 ** (-3 * t / room.echo) * (rand() < .5 ? -1 : 1)), norm = Math.hypot(...sizes);
      times.forEach((t, i) => taps.push([delay + extra + t, energy * sizes[i] / norm]));
    }
    if (room.wobble) taps.slice(0, 12).forEach(([t, g], n) => { // held in a hand: the nearest echoes never stand still
      const whole = Math.floor((t + .0004) * RATE), w = 2 * Math.PI * (.15 + .5 * rand()) / RATE, phase = 6.28 * rand(), size = room.wobble * gain / (1 + n / 3);
      for (let i = whole; i < out.length && i - whole < x.length; i++) out[i] += size * Math.sin(w * i + phase) * x[i - whole];
    });
    for (const [t, g] of taps) {
      const whole = Math.floor(t * RATE), part = t * RATE - whole, g0 = g * (1 - part), g1 = g * part;
      for (let i = whole + 1; i < out.length && i - whole - 1 < x.length; i++) out[i] += g0 * (x[i - whole] ?? 0) + g1 * x[i - whole - 1];
    }
  }
  return out;
}
// A made-up singer who reads the chart like a person: a little early or late, a little sharp or flat,
// sliding into notes, vibrato, an unsteady throat. They never match the music's sound wave.
// steady: a machine-perfect singer, no wobble at all. The hardest case for not being mistaken for the music.
function singer({ notes, shift, length, seed, high, steady }) {
  const rand = random(seed), out = new Float32Array(length);
  const formants = high ? [[850, 150], [1500, 220], [3000, 350]] : [[620, 120], [1100, 160], [2500, 300]];
  const size = f => formants.reduce((sum, [c, w], i) => sum + [1, .6, .3][i] / (1 + ((f - c) / w) ** 2), .12);
  let phase = 0, wander = 0, mood = 0;
  notes.forEach(([t, end, midi], index) => {
    const next = notes[index + 1]?.[0] ?? Infinity, human = steady ? 0 : 1, late = .012 * human * rand.normal(), off = .12 * human * rand.normal(), scoop = .5 + .8 * rand();
    const a = Math.max(0, Math.round((t + late) * RATE)), b = Math.round((Math.min(end, next) - .035 + .3 * late) * RATE), depth = human * (.1 + .15 * rand()), speed = 4.8 + 1.2 * rand();
    let gains = [], f = 0;
    for (let i = a; i < b && i < length; i++) {
      const tt = (i - a) / RATE, left = (b - i) / RATE;
      if ((i - a) % 64 === 0) {
        wander += .02 * human * rand.normal() - .01 * wander; mood += .03 * rand.normal() - .01 * mood;
        f = 440 * 2 ** ((midi + shift - 69 + off + wander + (tt < .05 ? -scoop * (1 - tt / .05) : 0) + (tt > .18 ? depth * Math.sin(2 * Math.PI * speed * tt) : 0)) / 12);
        gains = []; for (let h = 1; h <= 20 && h * f < 6000; h++) gains.push(size(h * f) / h ** .7 * (1 + .3 * mood));
      }
      phase += 2 * Math.PI * f / RATE; if (phase > 6.283185307179586) phase -= 6.283185307179586;
      let s = 0; for (let h = 1; h <= gains.length; h++) s += gains[h - 1] * Math.sin(h * phase);
      out[i] += (s + .03 * rand.normal()) * Math.min(1, tt / .025) * Math.min(1, left / .03);
    }
  });
  return out;
}
// A real recorded voice, moved about in time by up to 15 ms the way a person singing along is. Without this
// it would be the very same sound wave the music contains, which no singer can produce.
function singAlong(x, seed) {
  const rand = random(seed), out = new Float32Array(x.length), step = Math.round(1.2 * RATE);
  let from = 0, to = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % step === 0) { from = to; to = Math.max(-.015, Math.min(.015, .5 * to + .007 * rand.normal())); }
    const u = (i % step) / step, at = i - (from + (to - from) * u * u * (3 - 2 * u)) * RATE, whole = Math.floor(at);
    if (whole >= 0 && whole + 1 < x.length) out[i] = x[whole] + (x[whole + 1] - x[whole]) * (at - whole);
  }
  return out;
}
// The game's "Hear my guide melody" switch (on unless the player turns it off): a soft tone that plays the
// tune itself over a recorded song. Same shape as scheduleGuide() in index.html.
function addGuide(channels, notes, shift) {
  for (const [t, end, midi] of notes) {
    const a = Math.round(t * RATE), n = Math.round((end - t) * RATE), w = 2 * Math.PI * 440 * 2 ** ((midi + shift - 69) / 12) / RATE;
    for (let i = 0; i < n; i++) {
      let s = 0; for (let h = 1, sign = 1; h <= 9; h += 2, sign = -sign) s += sign * Math.sin(h * w * i) / (h * h);
      const v = .17 * .81 * s * Math.min(1, i / (.02 * RATE)) * Math.min(1, (n - i) / (.05 * RATE));
      for (const c of channels) if (a + i < c.length) c[a + i] += v;
    }
  }
}
const songCache = {};
function songSound(song, mode, guide = true) { // the notes, and the exact samples the game sends to the loudspeaker
  const key = song + mode + guide; if (songCache[key]) return songCache[key];
  const { run, sandbox } = gameHarness({ mode, view: 'lanes' });
  const play = JSON.parse(run(`JSON.stringify({notes:songPlay('${song}').notes.map(n=>[n.t,n.end,n.midi]),shift:songShift('${song}'),level:songPlay('${song}').level,audio:SONG_DATA['${song}'].audio??null})`));
  if (CAROLS.includes(song)) {
    sandbox.fakeCtx = { sampleRate: RATE, createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; } };
    run(`loadSongBuffer('${song}',fakeCtx)`); // a carol's piano is made at once, no download to wait for
    const buffer = run('Object.values(audioBufferCache)[0]');
    play.channels = [Float32Array.from(buffer.getChannelData(0))];
  } else play.channels = decode(play.audio, 2);
  play.channels = play.channels.map(c => c.slice(0, Math.ceil(play.level.end * RATE)));
  // What is really played: the game's own volume and its closing fade.
  const fade = (i) => Math.max(0, Math.min(1, (play.level.end - i / RATE) / Math.max(.001, play.level.end - play.level.fadeStart)));
  const scored = CAROLS.includes(song), loud = scored || !guide ? .85 : .45;
  play.played = play.channels.map(c => c.map((v, i) => v * loud * (i / RATE > play.level.fadeStart ? fade(i) : 1)));
  if (guide && !scored) addGuide(play.played, play.notes, play.shift);
  return songCache[key] = play;
}
// voice: 'low' | 'high' | 'steady' | 'recorded' | null (nobody sings). music: dB louder (+) or quieter (-) than the voice,
// or null for headphones. level: the voice's loudness at the microphone (and the yardstick when nobody sings).
function micSound({ song, mode = 'full', voice = 'low', music = null, level = .06, room = 'phone', delay = .0603, seed = 1, moveAt = null, skipAt = null, noise = room === 'android' ? .005 : .0006, guide = true, change: speaker }) {
  const play = songSound(song, mode, guide), spans = play.notes, length = Math.ceil((play.level.end + 1) * RATE), rand = random(seed + 77);
  const mic = new Float32Array(length);
  for (let i = 0; i < length; i++) mic[i] = noise * rand.normal();
  if (voice) {
    let sung = voice === 'recorded' ? singAlong(decode(play.audio.replace('audio/', 'separated/vocals/'), 1)[0], seed)
      : singer({ notes: play.notes, shift: voice === 'high' ? play.shift + 12 : play.shift, length, seed, high: voice === 'high', steady: voice === 'steady' });
    const gain = level / rmsOf(sung, spans);
    for (let i = 0; i < length; i++) mic[i] += gain * (sung[i] ?? 0);
  }
  if (music !== null) {
    const leak = speakerToMic(play.played, room, delay, seed + 5, speaker), gain = level * 10 ** (music / 20) / rmsOf(leak, spans);
    // moveAt: from this second the phone is held another way. skipAt: here the sound hiccups by 10 ms.
    const moved = moveAt === null ? null : speakerToMic(play.played, 'strained', delay + .0007, seed + 6), change = (moveAt ?? 0) * RATE;
    const gain2 = moved && gain * rmsOf(leak, spans) / rmsOf(moved, spans);
    for (let i = 0; i < length; i++) {
      const u = moved ? Math.max(0, Math.min(1, (i - change) / RATE)) : 0, at = skipAt !== null && i > skipAt * RATE ? i - 480 : i;
      mic[i] += gain * (1 - u) * (leak[at] ?? 0) + (u ? u * gain2 * (moved[at] ?? 0) : 0);
    }
  }
  for (let i = 0; i < length; i++) mic[i] = Math.max(-1, Math.min(1, mic[i]));
  return mic;
}
// Plays a microphone sound through the game's own code: analyser, pitch reader, guards, judge.
function playThrough({ song, mode = 'full', mic, seed = 1, setup = '', scoring = 'strict', detail = false, guide = true, fix = true, browserRate = RATE }) {
  const play = songSound(song, mode, guide), { run, sandbox } = gameHarness({ mode, view: 'lanes' }), rand = random(seed + 9);
  const lead = 1.7, clock = { wall: 0, early: 0 };
  // Many phones and PCs run their sound at 44100 samples a second instead of 48000.
  const at = sound => browserRate === RATE ? sound : Float32Array.from({ length: Math.floor(sound.length * browserRate / RATE) - 1 }, (_, i) => {
    const p = i * RATE / browserRate, w = Math.floor(p); return sound[w] + (sound[w + 1] - sound[w]) * (p - w);
  });
  mic = at(mic); const played = play.played.map(at);
  const newest = (sound, out) => { // the newest samples, in steps of 128 like a browser
    const end = Math.floor(clock.wall * browserRate / 128) * 128 - Math.round(lead * browserRate);
    for (let i = 0, at = end - out.length; i < out.length; i++, at++) out[i] = at >= 0 && at < sound.length ? sound[at] : 0;
  };
  sandbox.bench = { clock, lead, mic: out => newest(mic, out), taps: played.map(c => ({ fftSize: 4096, getFloatTimeDomainData: out => newest(c, out) })) };
  sandbox.performance = { now: () => clock.wall * 1000 };
  run(`currentSong='${song}'; songPreferences={}; comfort=null; scoringSelect.value='${scoring}'; console={...console,log(){}};
    drawBackground=drawHitZone=drawBird=drawCoin=()=>{};
    micEnabled=micReady=true; keyRatio=-1;
    audioCtx={state:'running',sampleRate:${browserRate},get currentTime(){return .0371+Math.floor(bench.clock.wall*${browserRate}/128)*128/${browserRate}}};
    analyser={fftSize:4096,getFloatTimeDomainData:out=>bench.mic(out)}; pitchBuffer=new Float32Array(4096);
    backingCtx={state:'running',sampleRate:${browserRate},baseLatency:0,outputLatency:0,get currentTime(){return (Math.floor(bench.clock.wall*${browserRate}/128)*128+bench.clock.early)/${browserRate}}};
    backingStartTime=bench.lead;
    if(${fix}) backingTaps=bench.taps;
    ${setup}
    startGame('${song}'); voiceTimer=1;`);
  const end = lead + play.notes.at(-1)[1] + .4, step = run('(()=>{sampleVoice(getBackingTrackTime(),0)})'), frame = run('(w)=>{if(state==="playing")gameLoop(w)}');
  let lastFrame = 0, n = 0; const rows = [], watch = detail && run(detail);
  for (clock.wall = .05; clock.wall < end; clock.wall += .012 + (n++ % 97 === 50 ? .025 : .002 * rand())) {
    clock.early = rand() < .1 ? 128 : 0; // now and then a browser's clock is one step ahead of its sound
    step(); if (watch) rows.push(watch());
    if (clock.wall - lastFrame > .016) { lastFrame = clock.wall; frame(clock.wall * 1000); }
  }
  const out = JSON.parse(run(`JSON.stringify({...performanceSummary(),counts:judgementCounts,grades:noteJudgements.map(e=>e.result?.name??'-')})`));
  out.leak = JSON.parse(run(`JSON.stringify(leakSummary())`));
  return { ...out, score: out.performance, rows };
}
module.exports = { micSound, playThrough, songSound, RATE, CAROLS };
