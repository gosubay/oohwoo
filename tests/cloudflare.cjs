// Start Wrangler in local mode first. This test refuses remote targets and redirects.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = process.argv[2];
if (!origin) { console.log('Skip local Worker smoke test. Pass the loopback URL to run.'); process.exit(0); }
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);

async function verify() {
  const files = [
    'index.html', 'manifest.webmanifest', 'assets/sprites/koel-cruise.png',
    ...['far','mid','near'].map(layer => 'assets/backgrounds/rainforest-' + layer + '.png'),
    ...['apple-touch-icon','icon-192','icon-512'].map(icon => 'assets/icons/' + icon + '.png'),
  ];
  for (const dir of ['audio','audio/comfort']) {
    const tracks = fs.readdirSync(path.join(root,dir)).filter(name => name.endsWith('.mp3'));
    assert.ok(tracks.length, 'Missing tracks in ' + dir);
    files.push(...tracks.map(name => dir + '/' + name));
  }
  for (const file of files) {
    const res = await fetch(origin + '/' + (file === 'index.html' ? '' : encodeURI(file)), { redirect:'error' });
    assert.equal(res.status,200,file);
    if (file.endsWith('.mp3')) assert.match(res.headers.get('content-type'), /^audio\//, file);
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(fs.readFileSync(path.join(root,file))),file);
  }
  const excluded = [
    '.git/config','.assetsignore','wrangler.jsonc','AGENTS.md','README.md','ooh-woo-game.html',
    'docs/VOICE-PILOT.md','tests/comparison.cjs','tools/serve.py','assets/sprites/koel-cruise-source.png',
    'assets/backgrounds/rainforest-preview.png','separated/vocals/1. Twinkle Twinkle Little Star.mp3',
    'debug-logs/example.json','audio/example.txt','missing.mp3',
  ];
  for (const file of excluded) {
    const res = await fetch(origin + '/' + encodeURI(file), { redirect:'error' });
    assert.equal(res.status,404,file);
  }
  console.log('PASS',files.length,'game files match byte for byte and',excluded.length,'excluded paths return 404.');
}
verify().catch(e => { console.error(e); process.exitCode = 1; });
