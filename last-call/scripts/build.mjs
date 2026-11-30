// Bundles src/ into one module and emits:
//   dist/index.html     full document for static hosting (the Cloudflare Worker serves this); it loads the game
//                       through party-embed.js, which seats a player sent from a hub lobby first
//   dist/app.<hash>.js  the bundle, beside it, and dist/party-embed.js
//   dist/scripts.js     both scripts as strings, for the Worker to serve
//   dist/artifact.html  skeleton-less page for claude.ai Artifacts (they add the document shell), bundle inline
//   dist/models/*.glb   the character models, fetched by the page (the Worker serves these too)
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, rmSync } from 'node:fs';

const out = await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: true, write: false,
  external: ['three', 'three/addons/*'], target: 'es2022', legalComments: 'none',
});
const js = out.outputFiles[0].text;
const app = `app.${createHash('sha256').update(js).digest('hex').slice(0, 12)}.js`;
const embed = readFileSync('public/party-embed.js', 'utf8');
const shell = readFileSync('index.html', 'utf8');
const tag = shell.match(/<script src="\/party-embed\.js" data-app="\.\/src\/main\.js"[^>]*><\/script>/)?.[0];
if (!tag) throw new Error('index.html is missing the party-embed.js script tag that loads ./src/main.js');
// relative, like the models, so the page also works opened from disk by the headless checks
const page = shell.replace(tag, () => tag.replace('src="/party-embed.js"', 'src="party-embed.js"').replace('data-app="./src/main.js"', `data-app="${app}"`));
const inline = shell.replace(tag, () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`);
mkdirSync('dist/models', { recursive: true });
for (const f of readdirSync('assets/models')) if (f.endsWith('.glb')) copyFileSync(`assets/models/${f}`, `dist/models/${f}`);
for (const f of readdirSync('dist')) if (/^app\.[0-9a-f]+\.js$/.test(f) && f !== app) rmSync(`dist/${f}`);
writeFileSync(`dist/${app}`, js);
writeFileSync('dist/party-embed.js', embed);
writeFileSync('dist/scripts.js', `export const appPath = ${JSON.stringify(`/${app}`)};\nexport const appJs = ${JSON.stringify(js)};\nexport const embedJs = ${JSON.stringify(embed)};\n`);
writeFileSync('dist/artifact.html', inline);
writeFileSync('dist/index.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="Last Call: a bluffing card game with a six-chamber revolver, played in a candle-lit tavern. Built with three.js.">
</head>
<body>
${page}
</body>
</html>
`);
console.log(`dist/index.html ${(Buffer.byteLength(page) / 1024).toFixed(1)} KB, dist/${app} ${(js.length / 1024).toFixed(1)} KB`);
