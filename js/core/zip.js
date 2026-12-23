// Lire et écrire une archive zip (.xmind, .vsdx, .xlsx), avec ce que le navigateur a déjà : aucune bibliothèque. La lecture a des plafonds, pour qu'une petite archive piégée ne remplisse pas la mémoire.
const LIMITS = { files: 200, bytes: 20 * 1024 * 1024 };
const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export const isZip = b => b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;

export async function inflate(bytes, room = LIMITS.bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > room) { await reader.cancel(); throw new Error('archive trop grande'); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
// `want(nom)` : les seuls fichiers à ouvrir. Rend une Map nom → octets.
export async function unzip(bytes, want, limits = LIMITS) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 66000 && v.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50) throw new Error('archive illisible');
  const count = v.getUint16(end + 10, true);
  if (count > limits.files) throw new Error('archive trop grande');
  const out = new Map();
  let at = v.getUint32(end + 16, true);
  let room = limits.bytes;
  for (let i = 0; i < count; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('archive illisible');
    const [method, size, nameLength, extra, comment, start] = [v.getUint16(at + 10, true), v.getUint32(at + 20, true), v.getUint16(at + 28, true), v.getUint16(at + 30, true), v.getUint16(at + 32, true), v.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra + comment;
    if (!want(name)) continue;
    if (v.getUint32(start, true) !== 0x04034b50 || ![0, 8].includes(method)) throw new Error('archive illisible');
    const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true);
    const packed = bytes.subarray(from, from + size);
    if (method === 0 && size > room) throw new Error('archive trop grande');
    const data = method === 0 ? packed.slice() : await inflate(packed, room);
    room -= data.length;
    out.set(name, data);
  }
  return out;
}
// Une archive sans compression : assez pour du texte, et lue par tous les outils. entries : [[nom, octets ou texte]].
export function zip(entries) {
  const enc = new TextEncoder();
  const parts = [];
  const index = [];
  let at = 0;
  const head = (sig, len, fill) => { const b = new Uint8Array(len); const v = new DataView(b.buffer); v.setUint32(0, sig, true); fill(v); return b; };
  for (const [name, content] of entries) {
    const n = enc.encode(name);
    const data = typeof content === 'string' ? enc.encode(content) : content;
    const crc = crc32(data);
    const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, n.length, true); };
    const start = at;
    parts.push(head(0x04034b50, 30, v => common(v, 4)), n, data);
    index.push(head(0x02014b50, 46, v => { v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, start, true); }), n);
    at += 30 + n.length + data.length;
  }
  const size = index.reduce((s, p) => s + p.length, 0);
  const end = head(0x06054b50, 22, v => { v.setUint16(8, entries.length, true); v.setUint16(10, entries.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); });
  const all = [...parts, ...index, end];
  const out = new Uint8Array(at + size + 22);
  let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}
