import { build } from 'esbuild';
import { copyFile, lstat, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, 'dist');
const stat = file => lstat(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; });

// dist/ is deleted below, so make sure it is only ever our own build output.
if ((await stat(out))?.isSymbolicLink()) throw new Error('dist is a link. Remove the link before building.');
if (await stat(path.join(out, 'data'))) throw new Error('dist/data exists. Move it somewhere safe before building.');
await rm(out, { recursive: true, force: true });
await mkdir(out);

// "asset:" imports a file's contents: fonts as base64, anything else as text. It reads packages by
// path, because most of them don't list their styles and fonts as importable.
const assets = {
  name: 'assets',
  setup(build) {
    build.onResolve({ filter: /^asset:/ }, ({ path: name }) => {
      const file = name.slice('asset:'.length);
      return { namespace: 'asset', path: file.startsWith('./') ? path.join(root, 'src', file) : path.join(root, 'node_modules', file) };
    });
    build.onLoad({ filter: /.*/, namespace: 'asset' }, async ({ path: file }) => ({ contents: await readFile(file), loader: file.endsWith('.woff2') ? 'base64' : 'text' }));
  },
};

const from = name => path.join(root, 'src', name);
const to = name => path.join(out, name);
await Promise.all([
  build({ entryPoints: [from('main.js')], outfile: to('main.js'), bundle: true, format: 'esm', platform: 'browser', target: 'es2022' }),
  build({ entryPoints: [from('backend.cjs')], outfile: to('backend.cjs'), bundle: true, format: 'cjs', platform: 'node', target: 'node22', loader: { '.md': 'text' }, plugins: [assets] }),
  copyFile(from('styles.css'), to('styles.css')),
  copyFile(path.join(root, 'manifest.json'), to('manifest.json')),
  copyFile(path.join(root, 'THIRD-PARTY.md'), to('THIRD-PARTY.md')),
]);
console.log(`Built ${out}`);
