// Microphone bench, part 2: plays one song on the local game in a throwaway Chrome whose microphone is a
// WAV file, so the real browser sound processing is tested without anyone singing. Nothing is installed
// and your own Chrome profile is not touched (the test Chrome gets a temporary profile, deleted afterwards).
//
//   1. start the game server:   python tools/serve.py 8080      (or start-game.bat)
//   2. make a microphone file:  node tools/mic-bench/make-mic-file.cjs mic.wav jinglebells full 0.25 0.5
//   3. play it:                 node tools/mic-bench/run.cjs mic.wav game
//
//   node tools/mic-bench/run.cjs <mic.wav> <game|on|off> [song=jinglebells] [mode=full] [muted]
//
// To hear the run without the speaker-leak fix: GAME_URL=http://localhost:8080/index.html?leak=off node tools/...
//
//   game    use the game's own microphone settings      on / off   force echo cancelling on or off
//   muted   no sound from the speakers. Echo cancelling then has nothing to cancel, so it tests nothing.
//
// The music plays out loud for the length of the song. The run saves its flight log to debug-logs/ like
// any other; read it with `node tools/flight-report.cjs`. Found with this bench on 2026-12-22: with echo
// cancelling on, an in-tune singer lost 56 of 97 Jingle Bells notes; with it off, 1.
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const [wavArg, echo = 'game', song = 'jinglebells', mode = 'full', muted] = process.argv.slice(2);
if (!wavArg || !['game', 'on', 'off'].includes(echo)) {
  console.error('Usage: node tools/mic-bench/run.cjs <mic.wav> <game|on|off> [song] [mode] [muted]'); process.exit(1);
}
const wav = path.resolve(wavArg);
const chromePath = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
if (!chromePath) { console.error('Chrome not found. Set CHROME to its path.'); process.exit(1); }
const GAME = process.env.GAME_URL || 'http://localhost:8080/index.html';
const port = 9300 + Math.floor(Math.random() * 400);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'oohwoo-mic-bench-'));
const chrome = spawn(chromePath, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`,
  '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
  '--window-size=480,940', ...(muted === 'muted' ? ['--mute-audio'] : []), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const finish = async code => {
  try { chrome.kill(); } catch (_) { /* already closed */ }
  await sleep(1200);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) { /* Chrome still letting go */ }
  process.exit(code);
};
(async () => {
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); } catch (_) { /* starting */ }
  }
  if (!target) throw new Error('The test Chrome did not start.');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const waiting = new Map(), lines = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
    else if (m.method === 'Runtime.consoleAPICalled') lines.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const page = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'page error');
    return r.result?.result?.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  if (echo !== 'game') await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = c => open(c && typeof c.audio === 'object' ? {...c, audio:{...c.audio, echoCancellation:${echo === 'on'}}} : c);
  })();` });
  await send('Page.navigate', { url: GAME });
  let ready = false;
  for (let i = 0; i < 80 && !ready; i++) {
    await sleep(250);
    try { ready = await page("typeof launchCurrentSong === 'function' && document.readyState === 'complete'"); } catch (_) { /* loading */ }
  }
  if (!ready) throw new Error(`The game did not load from ${GAME}. Is the local server running?`);
  const before = JSON.parse(await page(`(() => { currentSong='${song}'; playMode='${mode}'; scoringSelect.value='strict'; micEnabled=true;
    return JSON.stringify({build:GAME_BUILD, part:songPlay('${song}','${mode}').label, keyShift:songShift('${song}')}); })()`));
  if (!await page('launchCurrentSong(null)')) throw new Error('The song did not start.');
  const mic = JSON.parse(await page('JSON.stringify(micTiming.settings)'));
  console.log(`build ${before.build} · ${song} (${before.part}) · key shift ${before.keyShift} · echo cancelling ${mic.echoCancellation ? 'ON' : 'off'}` +
    ` (asked: ${echo}) · speakers ${muted === 'muted' ? 'muted' : 'audible'}`);
  let last = {};
  for (let i = 0; i < 1200; i++) {
    await sleep(500);
    last = JSON.parse(await page('JSON.stringify({state, score:Math.round(score), bestCombo, judgements:judgementCounts})'));
    if (last.state !== 'playing') break;
  }
  await sleep(1500);
  const j = last.judgements, hit = j.Perfect + j.Great + j.Good, all = hit + j.Miss;
  console.log(`notes hit ${hit} of ${all} (Perfect ${j.Perfect}, Great ${j.Great}, Good ${j.Good}, Miss ${j.Miss}) · score ${last.score} · best combo ${last.bestCombo}`);
  console.log(lines.filter(l => /flight-log|mic-level|leak|Mic error/.test(l)).join('\n'));
  const early = lines.map(l => /hears the music, (\d+) ms late/.exec(l)).some(m => m && +m[1] < 15);
  if (early) console.log('WARNING: the file ran ahead, so the music "arrived" less than 15 ms after it was played. No real phone does that. Ignore this run and repeat it.');
  ws.close();
  await finish(0);
})().catch(async error => { console.error('Bench failed:', error.message); await finish(1); });
