// Speaker-leak bench: how well does the game hear a singer while its own music comes out of the speaker?
// Made-up singers and a pretend phone, through the game's real listening and judging code. No browser, no
// microphone, no sound. Needs ffmpeg for recorded songs (the carols need nothing).
//
//   node tools/mic-bench/leak-bench.cjs                        the main table, before and after (about a minute)
//   node tools/mic-bench/leak-bench.cjs twinkle silentnight    other songs
//   node tools/mic-bench/leak-bench.cjs --hard                 the awkward cases: moved phone, cheap speaker, desk ...
//   node tools/mic-bench/leak-bench.cjs --wav mic.wav rowboat low 0      the same sound as a file for run.cjs
//                                       (voice: low, high, steady, recorded or none; music: dB against the voice, or headphones)
//
// "before" is the game with the leak fix switched off (?leak=off). Scores are out of 100; in brackets, notes hit.
const fs = require('node:fs'), os = require('node:os'), { fork } = require('node:child_process');
const { micSound, playThrough, songSound, RATE, CAROLS } = require('./leak-sim.cjs');

if (process.send) process.on('message', job => {
  const mic = micSound(job), one = fix => { const r = playThrough({ ...job, mic, fix }); return { score: r.score, hits: r.hits, total: r.total, leak: r.leak }; };
  process.send({ after: one(true), before: one(false) });
});
else main(process.argv.slice(2));

function runAll(jobs) { // one game per processor
  return new Promise(resolve => {
    const out = []; let next = 0, left = jobs.length;
    for (let i = 0; i < Math.min(os.cpus().length, jobs.length); i++) {
      const child = fork(__filename); let mine;
      const go = () => { if (next < jobs.length) { mine = next++; child.send(jobs[mine]); } else child.disconnect(); };
      child.on('message', result => { out[mine] = result; if (!--left) resolve(out); go(); });
      go();
    }
  });
}
async function main(args) {
  if (args[0] === '--wav') return writeWav(...args.slice(1));
  const hard = args[0] === '--hard'; if (hard) args.shift();
  const songs = args.length ? args : hard ? ['rowboat', 'jinglebells'] : ['twinkle', 'rowboat', 'jinglebells'];
  const cases = hard ? [
    ['music 12 dB louder than the voice', { music: 12 }], ['music 18 dB louder than the voice', { music: 18 }],
    ['phone running at 44100 Hz', { music: 0, browserRate: 44100 }],
    ['perfectly steady voice', { voice: 'steady', music: 0 }],
    ['faint voice, music as loud', { level: .02, music: 0 }],
    ['cheap phone at full volume', { music: 6, room: 'strained' }], ['cheap phone, nobody sings', { music: 6, room: 'strained', voice: null }],
    ['phone moved at 20 s', { music: 0, moveAt: 20 }], ['phone moved, nobody sings', { music: 0, moveAt: 20, voice: null }],
    ['sound hiccup at 20 s', { music: 0, skipAt: 20 }], ['sound arrives 0.5 s late', { music: 0, delay: .5 }],
    ['desk speakers, echoing room', { music: 0, room: 'desk' }], ['desk speakers, nobody sings', { music: 0, room: 'desk', voice: null }],
  ] : [
    ['low voice, headphones', {}], ['low voice, quiet speaker (-12 dB)', { music: -12 }], ['low voice, music as loud', { music: 0 }],
    ['low voice, music louder (+6 dB)', { music: 6 }],
    ['high voice, headphones', { voice: 'high' }], ['high voice, music as loud', { voice: 'high', music: 0 }],
    ['high voice, music louder (+6 dB)', { voice: 'high', music: 6 }],
    ['recorded voice, headphones', { voice: 'recorded' }], ['recorded voice, music as loud', { voice: 'recorded', music: 0 }],
    ['phone like Galvin\'s, low voice', { music: 0, room: 'android' }], ['phone like Galvin\'s, soft voice (+6 dB)', { music: 6, room: 'android' }],
    ['phone like Galvin\'s, nobody sings', { voice: null, music: 0, room: 'android' }],
    ['nobody sings, quiet speaker', { voice: null, music: -12 }], ['nobody sings, loud speaker', { voice: null, music: 6 }],
  ];
  const jobs = songs.flatMap(song => cases.filter(c => !(c[1].voice === 'recorded' && CAROLS.includes(song))).map(([label, o]) => ({ label, song, ...o })));
  const results = await runAll(jobs), cell = r => `${r.score.toFixed(0).padStart(4)} (${r.hits}/${r.total})`.padEnd(16);
  jobs.forEach((job, i) => {
    if (!i || jobs[i - 1].song !== job.song) console.log(`\n${job.song.padEnd(42)}${' before'.padEnd(16)} after`);
    console.log(job.label.padEnd(42) + cell(results[i].before) + cell(results[i].after) + (results[i].after.leak.hintMs > 1000 ? ` message shown ${Math.round(results[i].after.leak.hintMs / 1000)} s` : ''));
  });
}
// pad: silence before the song, so that in run.cjs the music reaches the fake microphone roughly 0.1 s after
// it is played, as on a phone. With less, the sound can arrive before it was played, which no real device does.
function writeWav(out, song, voice = 'low', music = '0', pad = '2.09', room = 'phone') {
  const mic = micSound({ song, voice: voice === 'none' ? null : voice, music: music === 'headphones' ? null : +music, room });
  const before = Math.round(pad * RATE), n = before + mic.length, wav = Buffer.alloc(44 + 2 * n), level = songSound(song, 'full').level;
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + 2 * n, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(2 * RATE, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(2 * n, 40);
  for (let i = 0; i < mic.length; i++) wav.writeInt16LE(Math.round(mic[i] * 32767), 44 + 2 * (before + i));
  fs.writeFileSync(out, wav);
  console.log(`${out}: ${song}, voice ${voice}, music ${music}${music === 'headphones' ? '' : ' dB against the voice'}, song ends at ${level.end} s. Play it with run.cjs <file> game ${song}`);
}
