// Compare two complete PC Jingle runs, speakers first. No recording, uploads or file writes.
const fs = require('node:fs');
const { gameHarness } = require('../tests/game-harness.cjs');
const usage = [
  'node tools/compare-voice.cjs speakers.json headphones.json',
  'Play Jingle Bells / Melody practice / Sing accurately twice on the same PC.',
  'Use speakers, then wired headphones. Keep the microphone, key, guide, volume and distance fixed.',
  'Stay silent for notes 1-4 (2.0 to 3.2 s), then sing from note 5 to the end.'
].join('\n');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const ratio = (n, d) => d ? n + '/' + d + ' (' + (100*n/d).toFixed(1) + '%)' : 'n/a';

function analyse(log) {
  check(log?.song === 'jinglebells' && log.part === 'Melody practice', 'Use Jingle Bells, Melody practice.');
  check(log.scoring === 'strict', 'Select Sing accurately (strict) for both runs.');
  check(log.endedBy === 'song-complete' && log.micEnabled === true, 'Finish the song with the microphone enabled.');
  check(Number.isInteger(log.keyShift) && typeof log.build === 'string', 'Missing key or build.');
  const {frames, notes, columns, readerCodes, inputCodes, noteGrades, judgements} = log;
  check([frames, notes, columns, readerCodes, inputCodes].every(a => Array.isArray(a) && a.length), 'Incomplete flight log.');
  const saved = noteGrades !== undefined;
  const required = ['ms','songTime','hz','rms','reader','input'];
  if (!saved) required.push('guard','register');
  const c = Object.fromEntries(columns.map((k,i) => [k,i]));
  check(new Set(columns).size === columns.length &&
    required.every(k => Number.isInteger(c[k])), 'Missing or duplicate columns.');

  const {run,sandbox} = gameHarness({mode:'full'});
  const chart = run("songPlay('jinglebells').notes.map(n => [n.t,n.end,n.midi])");
  const legacy = notes.length === 98;
  // Before the Dec 10 five-note edit there was a pickup and a different neighbour.
  if (legacy) chart.splice(16, 1, [8.9,9.2,67], [9.2,9.5,69]);
  check(notes.length === chart.length && chart.every((n,i) =>
    Array.isArray(notes[i]) && n.every((v,j) => v === notes[i][j])), 'Unexpected Jingle note count, pitch or timing.');
  const grades = ['Perfect','Great','Good','Miss'];
  check(grades.every(k => Number.isInteger(judgements?.[k]) && judgements[k] >= 0) &&
    grades.reduce((s,k) => s + judgements[k], 0) === notes.length, 'Invalid judgement totals.');
  if (saved) {
    check(Array.isArray(noteGrades) && noteGrades.length === notes.length &&
      grades.every(k => noteGrades.filter(g => g === k).length === judgements[k]),
      'Saved note grades do not match the judgement totals.');
  }

  sandbox.shift = log.keyShift;
  run("currentSong='jinglebells'; comfort=null; songPreferences.jinglebells=shift;");
  check(run('songShift(currentSong)') === log.keyShift, 'Unsupported key shift.');
  // Only older logs need reconstruction. Use the recorded register and overtone
  // corrections with the actual game judge. Rounded frame data can change grades.
  let judge;
  if (!saved) {
    sandbox.chart = chart;
    judge = run(`
      scoringMode='strict'; judgementCounts={Perfect:0,Great:0,Good:0,Miss:0};
      noteJudgements=chart.map(([t,end,midi])=>makeNoteJudgement({t,end,midi}));
      updateNoteJudgements`);
  }
  const weakLevel = run('FAINT_RMS');
  const stats = chart.map(() => ({frames:0,quiet:0,aperiodic:0,other:0,rms:[]}));
  let previousMs = -Infinity, previousTime = -Infinity, gaps = 0;
  for (const f of frames) {
    check(Array.isArray(f) && f.length === columns.length, 'Malformed frame.');
    const t = f[c.songTime], ms = f[c.ms], hz = f[c.hz], rms = f[c.rms];
    // Audio timestamps can jitter a few milliseconds backwards.
    check(Number.isFinite(t) && Number.isFinite(ms) && ms >= previousMs && t >= previousTime-.060, 'Invalid clock sequence.');
    if (previousTime >= 2 && t < chart.at(-1)[1] && t-previousTime > .060+1e-9) gaps++;
    previousMs = ms; previousTime = t;
    check(['mic','none'].includes(inputCodes[f[c.input]]), 'Use only microphone input.');
    check(Number.isFinite(hz) && hz >= 0 && (!hz || (Number.isFinite(rms) && rms >= 0)), 'Invalid pitch or loudness.');
    if (judge) {
      check(!hz || (Number.isInteger(f[c.register]) && Number.isInteger(f[c.guard])), 'Invalid pitch correction.');
      judge(t, hz ? 69 + 12*Math.log2(hz/440) + f[c.guard] - f[c.register] : null);
    }
    const i = chart.findIndex(([a,b]) => t >= a && t < b);
    if (i < 0) continue;
    const code = f[c.reader], reason = Number.isInteger(code) ? readerCodes[code] : code;
    check(typeof reason === 'string' && reason.length, 'Invalid reader code.');
    const s = stats[i];
    s.frames++;
    if (hz) s.rms.push(rms);
    else if (reason === 'quiet') s.quiet++;
    else if (reason === 'aperiodic') s.aperiodic++;
    else s.other++;
  }
  check(frames[0][c.songTime] <= chart[0][0] && previousTime >= chart.at(-1)[1] && stats.every(s => s.frames), 'Incomplete note timing coverage.');
  const missed = saved ? noteGrades.map(g => g === 'Miss') : run("noteJudgements.map(e => e.result.name === 'Miss')");
  function section(start, end) {
    const rows = stats.slice(start,end);
    const sum = key => rows.reduce((n,s) => n+s[key],0);
    const rms = rows.flatMap(s => s.rms).sort((a,b) => a-b);
    const n = rms.length;
    return {notes:rows.length, misses:missed.slice(start,end).filter(Boolean).length,
      frames:sum('frames'), voiced:n, quiet:sum('quiet'), aperiodic:sum('aperiodic'), other:sum('other'),
      weak:rms.filter(v => v < weakLevel).length, median:n ? (rms[(n-1)>>1]+rms[n>>1])/2 : null};
  }
  const warnings = [];
  if (legacy) warnings.push('Legacy 98-note chart. Repeat on the revised 97-note version.');
  if (gaps) warnings.push(gaps + ' song-clock gaps over 60 ms.');
  if (!log.micReady) warnings.push('Microphone was not ready at startup.');
  const total = missed.filter(Boolean).length;
  if (total !== log.judgements.Miss) warnings.push('Regraded misses ' + total + ' differ from recorded ' + log.judgements.Miss + '.');
  return {silent:section(0,4), sung:section(4), focus:section(chart.findIndex(n=>n[0]===30.8),chart.findIndex(n=>n[0]===33.5)),
    warnings, weakLevel, saved};
}

function compare(a,b) {
  const reports = [a,b].map((log,i) => {
    try { return analyse(log); }
    catch (e) { throw new Error((i ? 'Headphones' : 'Speakers') + ' log: ' + e.message); }
  });
  const lines = [];
  if (JSON.stringify(a.frames) === JSON.stringify(b.frames)) lines.push('WARNING: Identical runs. Supply two independent trials.');
  for (const field of ['build','keyShift','userAgent']) {
    if (a[field] !== b[field]) lines.push('WARNING: Different ' + field + ' between trials.');
  }
  if (a.notes.length !== b.notes.length) lines.push('WARNING: Different charts. Repeat both trials on the same version.');
  const capture = log => [log.mic?.sampleRate,...['echoCancellation','noiseSuppression','autoGainControl'].map(k => log.mic?.settings?.[k])];
  if ([a,b].some(log => capture(log).some(v => v == null))) lines.push('WARNING: Some capture settings are unknown.');
  if (JSON.stringify(capture(a)) !== JSON.stringify(capture(b))) lines.push('WARNING: Capture settings differ.');
  lines.push('Output labels follow argument order. The logs cannot verify the output route, silence or cause of a difference.',
    'Due frames only. Aperiodic means no stable pitch. Weak = voiced RMS below ' + reports[0].weakLevel + ' per frame.');
  reports.forEach((report,i) => {
    const source = report.saved ? 'recorded note grades' : 'estimated grades from rounded frames';
    lines.push((i ? 'Headphones' : 'Speakers') + ' (' + source + ')', ...report.warnings.map(w => 'WARNING: ' + w));
    lines.push('  Hits during requested silence ' + (4-report.silent.misses) + '/4');
    for (const [label,s] of [['Silent notes 1-4',report.silent],['Sung from note 5',report.sung],['  Within sung 30.8-33.5s',report.focus]]) {
      lines.push('  ' + label + '  misses ' + ratio(s.misses,s.notes) + '  voiced ' + ratio(s.voiced,s.frames),
        '    quiet ' + ratio(s.quiet,s.frames) + '  aperiodic ' + ratio(s.aperiodic,s.frames) + '  other ' + s.other +
        '  weak ' + ratio(s.weak,s.voiced) + '  median voiced RMS ' + (s.median?.toFixed(4) ?? 'n/a'));
    }
  });
  return lines.join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else if (args.length !== 2) { console.error(usage); process.exitCode = 1; }
  else try {
    const logs = args.map(file => {
      try { return JSON.parse(fs.readFileSync(file,'utf8')); }
      catch { throw new Error('Could not read both JSON flight logs. Check the paths and file format.'); }
    });
    console.log(compare(...logs));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = { analyse, compare };
