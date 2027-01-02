// Microphone bench, part 1: writes a WAV that a test Chrome uses as its microphone.
// It holds a synthetic singer singing a carol's chart and, if asked, the game's own piano guide
// mixed in quietly, the way a microphone hears loudspeakers ("leak").
//
//   node tools/mic-bench/make-mic-file.cjs <out.wav> [song=jinglebells] [mode=full] [voice=0.25] [leak=0] [pad=1.89]
//
//   voice  loudness of the singer (0 = nobody sings)        leak  loudness of the leaked guide (0 = headphones)
//   pad    seconds from "microphone opens" to song time 0. If run.cjs reports the voice early or late, change it.
//
// Carols only. For a recorded song, or for a phone-like speaker and room, use
//   node tools/mic-bench/leak-bench.cjs --wav mic.wav twinkle low 0
// Do not mix a song's own separated vocal straight back with the song (the recipe this file used to give):
// that "singer" is the very same sound wave the music contains, which no person can produce, and since
// 2027-01-02 the game takes its own music away (see SPEAKER LEAK in index.html).
const fs = require('node:fs');
const { gameHarness } = require('../../tests/game-harness.cjs');
const [out, song = 'jinglebells', mode = 'full', voiceArg = '0.25', leakArg = '0', padArg = '1.89'] = process.argv.slice(2);
if (!out) { console.error('Usage: node tools/mic-bench/make-mic-file.cjs <out.wav> [song] [mode] [voice] [leak] [pad]'); process.exit(1); }
const voice = +voiceArg, leak = +leakArg, pad = +padArg;
const { run } = gameHarness({ mode });
const play = JSON.parse(run(`JSON.stringify({scoreBased:!!songPlay('${song}','${mode}').scoreBased,shift:songShift('${song}'),
  notes:songPlay('${song}','${mode}').notes.map(n=>[n.t,n.end,n.midi])})`));
if (!play.scoreBased) { console.error('Carols only. For recorded songs: node tools/mic-bench/leak-bench.cjs --wav'); process.exit(1); }
const { notes, shift } = play;   // shift: the key a first-time player gets; the guide plays in it, the singer sings in it
const rate = 48000, total = Math.ceil((pad + notes[notes.length - 1][1] + 4) * rate);
const sung = new Float32Array(total), guide = new Float32Array(total);
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
let phase = 0;
for (const [t, end, midi] of notes) {
  // The singer: slides up into each note, light vibrato on held notes, a 40 ms breath before the next.
  const a = Math.round((pad + t) * rate), b = Math.round((pad + end - 0.04) * rate), f0 = hz(midi + shift);
  for (let i = a; i < b && i < total; i++) {
    const tt = (i - a) / rate, left = (b - i) / rate;
    const scoop = tt < 0.07 ? -2.5 * (1 - tt / 0.07) : 0, vibrato = tt > 0.18 ? 0.18 * Math.sin(2 * Math.PI * 5.5 * tt) : 0;
    const f = f0 * 2 ** ((scoop + vibrato) / 12);
    phase += 2 * Math.PI * f / rate;
    let s = 0;
    for (let h = 1; h <= 10 && h * f < 7000; h++)
      s += Math.sin(h * phase) * (1 / (1 + ((h * f - 650) / 700) ** 2) + 0.5 / (1 + ((h * f - 1100) / 500) ** 2) + 0.25) / h;
    sung[i] = s * Math.min(1, tt / 0.02) * Math.min(1, left / 0.03);
  }
  // The leak: the same piano the game renders in loadSongBuffer(), 60 ms late (speaker to microphone).
  const first = Math.round((pad + t + 0.06) * rate), length = Math.round((end - t) * rate), f = hz(midi + shift);
  for (let i = 0; leak > 0 && i < length && first + i < total; i++) {
    const tt = i / rate, p = 2 * Math.PI * f * tt;
    guide[first + i] += 0.24 * Math.min(1, tt / 0.008) * Math.min(1, (length - i) / (rate * 0.025)) * Math.exp(-2.2 * tt) *
      (Math.sin(p) + 0.32 * Math.sin(2 * p) + 0.12 * Math.sin(3 * p));
  }
}
let peak = 0; for (const v of sung) peak = Math.max(peak, Math.abs(v));
const gain = peak > 0 ? voice * 1.9 / peak : 0;
const wav = Buffer.alloc(44 + total * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + total * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(total * 2, 40);
for (let i = 0; i < total; i++)
  wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round((sung[i] * gain + guide[i] * leak) * 32767))), 44 + i * 2);
fs.writeFileSync(out, wav);
console.log(`${out}: ${notes.length} notes of ${song} (${mode}), key shift ${shift}, voice ${voice}, leak ${leak}, pad ${pad} s`);
