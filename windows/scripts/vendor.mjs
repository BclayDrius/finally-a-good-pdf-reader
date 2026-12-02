// Copies the pdf.js runtime from node_modules into renderer/vendor (no CDN, nothing is fetched at run time).
// Runs on `npm install` (postinstall) and before `npm run dist`. Works on Windows, macOS and Linux.
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'pdfjs-dist');
const dst = join(root, 'renderer', 'vendor', 'pdfjs');

if (!existsSync(src)) {
  console.error('vendor: pdfjs-dist is not installed yet (run `npm install` first).');
  process.exit(process.env.npm_lifecycle_event === 'postinstall' ? 0 : 1);
}

rmSync(dst, { recursive: true, force: true });
mkdirSync(dst, { recursive: true });

const copy = (from, to = from) => cpSync(join(src, from), join(dst, to), { recursive: true });
copy('build/pdf.min.mjs', 'pdf.min.mjs');
copy('build/pdf.worker.min.mjs', 'pdf.worker.min.mjs');
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) if (existsSync(join(src, dir))) copy(dir);
copy('LICENSE', 'LICENSE');

const version = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8')).version;
console.log(`vendor: pdf.js ${version} -> renderer/vendor/pdfjs`);
