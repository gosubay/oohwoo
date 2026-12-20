const assert = require('node:assert/strict');
const {gameHarness} = require('./game-harness.cjs');

(async () => {
  const {run, sandbox, element, saved} = gameHarness();
  const optIn = element('compareRecord');
  const settings = Array.from(saved);
  const downloads = [];
  let now = 1000, exported, releasedUrl, networkRequests = 0;
  sandbox.performance = {now: () => now};
  sandbox.location = {hostname: 'localhost'};
  sandbox.fetch = () => { networkRequests++; return Promise.resolve(); };
  sandbox.Blob = class {
    constructor(parts, options) { this.parts = parts; this.type = options.type; }
  };
  sandbox.URL = {
    createObjectURL(blob) { exported = blob; return 'blob:test'; },
    revokeObjectURL(url) { releasedUrl = url; }
  };
  sandbox.document.createElement = tag => {
    assert.equal(tag, 'a');
    return {click() { downloads.push(this.download); }, remove() {}};
  };
  sandbox.document.body = {appendChild() {}, classList: {add() {}, remove() {}}};
  run(`
    getBackingTrackTime = () => 0;
    launchCurrentSong = async () => { micReady = micEnabled; startGame(currentSong); return true; };
    let diagnosticTestPitch = -1;
    detectPitch = () => {
      pitchReading = {...pitchReading, frequency: diagnosticTestPitch, voiced: diagnosticTestPitch > 0,
        confidence: .9876, rms: .012345, reason: diagnosticTestPitch > 0 ? 'voiced' : 'quiet',
        windowMs: 42.67, pollIntervalMs: 12, audioTime: null};
      return diagnosticTestPitch;
    };
    showComparison();
  `);

  const start = (view, input = 'voice') => run(`
    Object.assign(comparisonChoice, {piece:'twinkle', view:'${view}', input:'${input}', motion:'B2'});
    startComparison();
  `);
  const sample = (time, hz) => {
    now += 12;
    run(`diagnosticTestPitch = ${hz}; sampleVoice(${time}, .012);`);
  };
  const report = () => JSON.parse(run('JSON.stringify(lastCompareDiagnostics)'));
  const activeLength = () => run('compareDiagnostics?.samples.length ?? 0');

  optIn.checked = false;
  await start('B');
  sample(.012, 440);
  run('quitSong()');
  assert.equal(run('hasCompareDiagnostics()'), false, 'voice recording requires opt-in');

  optIn.checked = true;
  await start('B');
  sample(.012, 440);
  sample(.024, -1);
  run('quitSong()');
  assert.equal(run('hasCompareDiagnostics()'), true);
  assert.equal(run('compareDiagnosticsLabel()'), 'B2');
  assert.equal(element('compareSave').hidden, false);
  assert.equal(element('compareSave').textContent, 'Save B2 log');
  const early = report();
  assert.equal(early.build, run('GAME_BUILD'));
  assert.equal(early.song, 'twinkle');
  assert.equal(early.variant, 'B2');
  assert.equal(early.endedBy, 'left-early');
  assert.ok(early.notes.every(note => note.grade === null), 'unplayed notes stay unresolved');
  assert.equal(early.samples.length, 2);
  const reading = Object.fromEntries(early.columns.map((name, i) => [name, early.samples[0][i]]));
  assert.equal(reading.songTimeSeconds, .012);
  assert.equal(reading.readerHz, 440);
  assert.equal(reading.guardedHz, 440);
  assert.ok(Number.isFinite(reading.candidateMidi));
  assert.equal(reading.confidence, .988);
  assert.equal(reading.rms, .01235);
  assert.equal(reading.readerReason, 'voiced');
  assert.equal(reading.observed, true);
  assert.equal(early.samples[1][early.columns.indexOf('readerHz')], null);
  assert.equal(early.samples[1][early.columns.indexOf('readerReason')], 'quiet');

  await start('A', 'practice');
  sample(.012, 440);
  run('quitSong()');
  assert.deepEqual(report(), early, 'practice cannot replace the last voice report');

  await start('C1');
  sample(.012, 440);
  assert.equal(activeLength(), 1);
  run('fallbackJudgementUsed = true; keyRatio = .5;');
  sample(.024, 440);
  assert.equal(activeLength(), 1, 'key input is never a recorded sample');
  run('quitSong()');
  assert.deepEqual(report(), early, 'switching to practice discards the mixed run');

  await start('C2');
  sample(.012, 440);
  run(`
    comparison.arcade.offset = .5;
    comparison.arcade.locked = true;
    const firstDiagnosticNote = noteJudgements[0];
    firstDiagnosticNote.guided = {held:.14, required:.13, caughtAt:2.15, cents:27, mean:60.5};
    firstDiagnosticNote.resolved = true;
    firstDiagnosticNote.result = {name:'Perfect', gold:true, reason:'tuned'};
    Object.assign(noteJudgements[1], {resolved:true, result:{name:'Miss', gold:false, reason:'gap', saved:true}});
    songComplete();
  `);
  assert.equal(run('compareDiagnosticsLabel()'), 'C2');
  const completed = report();
  assert.equal(completed.endedBy, 'song-complete');
  assert.equal(completed.arcade.offsetSemitones, .5);
  assert.equal(completed.arcade.offsetLocked, true);
  const first = completed.notes[0];
  assert.equal(first.grade, 'Perfect');
  assert.equal(first.gold, true);
  assert.equal(first.reason, 'tuned');
  assert.equal(first.holdSeconds, .14);
  assert.equal(first.caughtAtSeconds, 2.15);
  assert.equal(completed.notes[1].reason, 'gap');
  assert.equal(completed.notes[1].saved, true);
  assert.ok(completed.notes.every(note => note.grade !== null));
  assert.equal(downloads.length, 0, 'finishing never automatically downloads');
  assert.deepEqual(Array.from(saved), settings, 'comparison diagnostics do not touch local storage');
  assert.doesNotMatch(JSON.stringify(completed), /deviceId|userAgent|audioTime|Float32Array|startedAt/);

  sandbox.setTimeout = fn => fn();
  run('downloadCompareDiagnostics()');
  assert.deepEqual(downloads, ['oohwoo-comparison-twinkle-C2.json']);
  assert.equal(exported.type, 'application/json');
  assert.deepEqual(JSON.parse(exported.parts[0]), completed);
  assert.equal(releasedUrl, 'blob:test');
  assert.equal(run('hasCompareDiagnostics()'), false, 'saving frees the cached report');
  assert.equal(networkRequests, 0, 'comparison diagnostics must stay in the browser');

  await start('A');
  sample(.012, 440);
  run(`
    const row = compareDiagnostics.samples[0];
    compareDiagnostics.samples = Array(COMPARE_DIAGNOSTIC_MAX_SAMPLES).fill(row);
  `);
  sample(.024, -1);
  assert.equal(activeLength(), run('COMPARE_DIAGNOSTIC_MAX_SAMPLES'));
  assert.equal(run('compareDiagnostics.truncated'), true);
  run('clearCompareDiagnostics(); quitSong();');
  assert.equal(run('hasCompareDiagnostics()'), false, 'revoking opt-in discards pending capture');
  console.log('PASS: opted-in voice comparison exports, privacy, practice isolation, report lifecycle, and sample cap.');
})().catch(error => { console.error(error); process.exitCode = 1; });
