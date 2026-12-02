import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await cp('src', 'dist/src', { recursive: true });

const paths = ['index.html', 'favicon.svg', 'manifest.webmanifest', 'src/app.js', 'src/code.js', 'src/lists.js', 'src/panels.js', 'src/style.css'];
const worker = await readFile('public/sw.js', 'utf8');
const digest = createHash('sha256').update(worker);
for (const path of paths) digest.update(path).update(await readFile(`dist/${path}`));
const version = digest.digest('hex').slice(0, 16);
await writeFile('dist/sw.js', worker
  .replace('__PACK_BUILD__', version)
  .replace('/* __PACK_SHELL__ */ []', JSON.stringify(paths)));
