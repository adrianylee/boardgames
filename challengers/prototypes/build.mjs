// Inlines src/shared.js into each prototype so every page is one standalone file.
import fs from 'node:fs';
const dir = new URL('./src/', import.meta.url);
const shared = fs.readFileSync(new URL('shared.js', dir), 'utf8');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.html'))) {
  const html = fs.readFileSync(new URL(f, dir), 'utf8').replace('<!--SHARED-->', () => `<script>\n${shared}\n</script>`);
  fs.writeFileSync(new URL(`./${f}`, import.meta.url), html);
}
