// Writes test-fixtures/locked.pdf: a one-page PDF encrypted with the standard security handler (RC4 40-bit, revision 2).
// The user password is "open". Used to test the password prompt. No external tools needed.
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'test-fixtures');
mkdirSync(out, { recursive: true });

const md5 = (...bufs) => { const h = createHash('md5'); bufs.forEach((b) => h.update(b)); return h.digest(); };
function rc4(key, data) {
  const S = Array.from({ length: 256 }, (_, i) => i);
  let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + S[i] + key[i % key.length]) & 255; [S[i], S[j]] = [S[j], S[i]]; }
  const o = Buffer.alloc(data.length);
  let a = 0, b = 0;
  for (let k = 0; k < data.length; k++) {
    a = (a + 1) & 255; b = (b + S[a]) & 255; [S[a], S[b]] = [S[b], S[a]];
    o[k] = data[k] ^ S[(S[a] + S[b]) & 255];
  }
  return o;
}
const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex');
const pad = (pw) => Buffer.concat([Buffer.from(pw, 'latin1'), PAD]).subarray(0, 32);

const ID = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
const P = -4;
const O = rc4(md5(pad('owner')).subarray(0, 5), pad('open'));
const pBuf = Buffer.alloc(4); pBuf.writeInt32LE(P);
const key = md5(pad('open'), O, pBuf, ID).subarray(0, 5);
const U = rc4(key, PAD);
const objKey = (n) => md5(key, Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, 0, 0])).subarray(0, 10);

const hex = (b) => `<${b.toString('hex')}>`;
const content = Buffer.from('BT /F1 28 Tf 72 700 Td (This PDF was locked. You found the password!) Tj ET', 'latin1');
const enc = rc4(objKey(4), content);

const objs = [];
objs[1] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>');
objs[2] = Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
objs[3] = Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>');
objs[4] = Buffer.concat([Buffer.from(`<< /Length ${enc.length} >>\nstream\n`), enc, Buffer.from('\nendstream')]);
objs[5] = Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
objs[6] = Buffer.from(`<< /Filter /Standard /V 1 /R 2 /O ${hex(O)} /U ${hex(U)} /P ${P} >>`);

let pdf = Buffer.from('%PDF-1.4\n');
const offs = [];
for (let i = 1; i < objs.length; i++) {
  offs[i] = pdf.length;
  pdf = Buffer.concat([pdf, Buffer.from(`${i} 0 obj\n`), objs[i], Buffer.from('\nendobj\n')]);
}
const xref = pdf.length;
let x = `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
for (let i = 1; i < objs.length; i++) x += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
x += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Encrypt 6 0 R /ID [${hex(ID)} ${hex(ID)}] >>\nstartxref\n${xref}\n%%EOF\n`;
writeFileSync(join(out, 'locked.pdf'), Buffer.concat([pdf, Buffer.from(x)]));
console.log('locked.pdf written (password: open)');
