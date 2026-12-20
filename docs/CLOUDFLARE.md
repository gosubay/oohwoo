# OohWoo on Cloudflare Workers

The standalone game is at https://oohwoo.galvingames.workers.dev/. The Worker name is `oohwoo`. Bro Fighters has a separate Worker on the same subdomain. Keep this project independent of both Bro Fighters and Jio Kaki.

The repository already uses Cloudflare Workers Builds. [The PR #1 merge check](https://github.com/gosubay/oohwoo/runs/156046265201) succeeded and the site showed version 2026-12-20.1. GitHub Pages is a separate deployment. An empty GitHub Actions list or commit status does not tell you whether the Cloudflare check ran.

## Build settings

Use the repository root, no compilation step, production branch `main`, and the root Wrangler config. Cloudflare's standard production command is `npx wrangler deploy`. The verified non-production command here is `npx wrangler preview`. Keep the top-level `previews` object in `wrangler.jsonc`, even when empty. The preview command requires that explicit opt-in. Branch builds use the same public assets and leave production traffic on the production branch. Dashboard values and credentials belong in Cloudflare. No second deploy workflow or repository token is needed.

`.assetsignore` restricts the root asset directory to the game, manifest, runtime sprites and icons, and playback MP3s. Keep original vocals, scripts, logs, design sources and working copies out of that list. If the game gains another asset type, update the list and the smoke test together. This filter only applies to the Worker. It cannot restrict access through GitHub or other hosting.

## Verify before merging

Run the following from the repository root using a recent Wrangler 4 with preview support. The dry run does not publish. Its initial file count includes paths that the asset filter subsequently ignores.

```sh
npx wrangler deploy --dry-run
npx wrangler dev --local --ip 127.0.0.1 --port 8787
```

With that local process running, use a second terminal.

```sh
node tests/cloudflare.cjs http://127.0.0.1:8787
```

The smoke test compares each game file with its source and checks that excluded paths return 404. It only accepts a loopback URL. For recording a local flight, continue using `tools/serve.py`. The Worker is static and has no recording endpoint.

On GitHub inspect **Checks → Workers Builds: oohwoo** for the exact branch commit. After a merge inspect that check again on the new main commit and compare the live menu version with `GAME_BUILD` in that commit. For a config-only change the menu version stays the same. Check a song and the excluded paths too. For a failed build, open that check's Cloudflare log and confirm the project root, command and Worker name before changing credentials or retriggering.
