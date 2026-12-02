// Generates the sample PDFs in test-fixtures/ with headless Chrome (original text, nothing from personal files).
// usage: node scripts/make-fixtures.mjs   (needs Google Chrome; playwright-core is a devDependency)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'test-fixtures');
mkdirSync(out, { recursive: true });

let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const S = [
  'A good page does not shout; it waits for the reader to arrive and then gets out of the way.',
  'Margins are not empty space, they are the place where the eye rests between one thought and the next.',
  'The first lamps in the reading room were turned down at dusk, so that the pages glowed instead of glared.',
  'Nobody remembers the typeface of a book they loved, but everybody remembers how the lines felt to follow.',
  'She kept a thin pencil behind her ear and marked only the sentences she meant to return to.',
  'In the quiet margin of the afternoon the library hummed with the sound of turning paper.',
  'A bookmark is a small promise that the story will still be there tomorrow, exactly where it was left.',
  'Slow reading is not slow thinking; it is thinking that has been given a chair and a cup of tea.',
  'The night shift of the lamp turned the white of the page into the colour of warm bread.',
  'When the light is low, contrast is a kindness: enough to read by, never enough to ache.',
  'Long lines tire the eye, short lines tire the patience, and the best column is the one you stop noticing.',
  'He scrolled too far, as everyone does, and what he wanted most was a way back to the exact place he had been.',
  'A reader who can resume anywhere never has to remember where anything was.',
  'The index at the back of the book is a map drawn by someone who has already walked every road.',
  'Between chapters the paper breathes; the white space is part of the sentence before and the sentence after.',
  'Words arrive in order, but meaning arrives all at once, usually a paragraph later than expected.',
  'There is a kind of silence that only exists inside a good book, and it is made entirely of attention.',
  'The harbour clock struck nine, and the whole town leaned a little closer to its lamps.',
  'Every footnote is a small door; most are better left closed, a few lead somewhere wonderful.',
  'Press a thumb to the edge of the pages and the whole story flickers by like a slow flip-book.',
];
const TITLES = ['On Margins', 'The Weight of Paper', 'A Lamp at Dusk', 'Following the Line', 'The Pencil Behind the Ear', 'Quiet Afternoons', 'Small Promises',
  'Slow Reading', 'Warm Light', 'Kind Contrast', 'The Right Column', 'Finding the Way Back', 'Resuming Anywhere', 'The Index', 'White Space',
  'Meaning Arrives Late', 'Inside the Silence', 'The Harbour Clock', 'Footnotes', 'The Flip-Book'];

const para = () => `<p>${Array.from({ length: 4 + Math.floor(rnd() * 4) }, () => pick(S)).join(' ')}</p>`;
const chapters = Array.from({ length: 40 }, (_, i) => `
  <section>
    <h2>Chapter ${i + 1}</h2>
    <h1>${TITLES[i % TITLES.length]}${i >= TITLES.length ? ' II' : ''}</h1>
    ${i === 0 ? '<blockquote>“Call me Ishmael.” — Herman Melville, <em>Moby-Dick</em> (1851, public domain)</blockquote>' : ''}
    ${para()}${para()}${para()}
  </section>`).join('');

const book = `<!doctype html><meta charset="utf-8"><title>The Quiet Margin</title><style>
  @page { size: 6in 9in; margin: 0.8in 0.7in; }
  body { font: 11.5pt/1.55 Georgia, 'Times New Roman', serif; color: #1b1b1b; }
  section { break-before: page; }
  section:first-of-type { break-before: auto; }
  h2 { font: 600 9pt/1 -apple-system, 'Helvetica Neue', Arial, sans-serif; letter-spacing: .06em; text-transform: uppercase; color: #777; margin: 0 0 6pt; }
  h1 { font-size: 24pt; margin: 0 0 18pt; font-weight: 600; }
  p { margin: 0 0 9pt; text-align: left; hyphens: auto; }
  blockquote { margin: 0 0 14pt; padding-left: 12pt; border-left: 2pt solid #1A9499; color: #444; font-style: italic; }
</style><body>
  <section style="text-align:center;padding-top:2.4in"><h2>A short book for testing</h2><h1 style="font-size:34pt">The Quiet Margin</h1><p style="text-align:center;color:#666">Original sample text for Finally a good PDF reader</p></section>
  ${chapters}`;

// 64x64 PNG gradient made on the fly (no external image)
const tiny = `<!doctype html><meta charset="utf-8"><title>Tiny with image</title><style>
  @page { size: 5in 4in; margin: .4in; } body { font: 12pt/1.5 Georgia, serif; } img { width: 2.2in; border-radius: 10px; }</style><body>
  <h1>A tiny PDF with an image</h1>
  <canvas id="c" width="320" height="200" style="display:none"></canvas>
  <img id="i" />
  <p>This page holds one picture and two short paragraphs. It is used to check thumbnails and the theme filters on photos.</p>
  <script>
    const c = document.getElementById('c'), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 320, 200); g.addColorStop(0, '#f7b733'); g.addColorStop(.5, '#fc4a1a'); g.addColorStop(1, '#1A9499');
    x.fillStyle = g; x.fillRect(0, 0, 320, 200); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(240, 60, 28, 0, 7); x.fill();
    document.getElementById('i').src = c.toDataURL('image/png');
  </script></body>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [name, html, opts] of [['sample-book.pdf', book, { preferCSSPageSize: true }], ['tiny-image.pdf', tiny, { preferCSSPageSize: true }]]) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(150);
  const buf = await page.pdf({ printBackground: true, ...opts });
  writeFileSync(join(out, name), buf);
  console.log(name, buf.length, 'bytes');
}
await browser.close();
