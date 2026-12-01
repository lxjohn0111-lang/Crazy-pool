// Packs the Vite build into ONE self-contained index.html (JS, CSS and fonts inlined)
// and zips it for upload to CrazyGames:  crazygames-upload/crazy-pool-crazygames.zip
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'dist');
const outDir = path.join(root, 'crazygames-upload');
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

// inline stylesheets
html = html.replace(/<link rel="stylesheet"[^>]*href="\.?\/?([^"]+\.css)"[^>]*>/g, (_, href) => {
  const css = fs.readFileSync(path.join(dist, href), 'utf8');
  return `<style>\n${css}\n</style>`;
});

// inline module scripts (kept in place: module scripts are deferred, so order is preserved)
html = html.replace(/<script type="module"[^>]*src="\.?\/?([^"]+\.js)"[^>]*><\/script>/g, (_, src) => {
  let js = fs.readFileSync(path.join(dist, src), 'utf8');
  // never let the bundle terminate the inline <script> element early
  js = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  return `<script type="module">\n${js}\n</script>`;
});

const leftovers = html.match(/(src|href)="\.?\/?assets\/[^"]+"/g);
if (leftovers) throw new Error('un-inlined asset references remain: ' + leftovers.join(', '));

fs.mkdirSync(outDir, { recursive: true });
for (const f of ['index.html', 'crazy-pool-crazygames.zip']) fs.rmSync(path.join(outDir, f), { force: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html);
const zip = path.join(outDir, 'crazy-pool-crazygames.zip');
execFileSync('zip', ['-9', '-j', '-q', zip, path.join(outDir, 'index.html')]);
const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0) + ' KB';
console.log(`single-file index.html: ${kb(path.join(outDir, 'index.html'))}`);
console.log(`upload zip:             ${kb(zip)}  -> ${path.relative(root, zip)}`);
