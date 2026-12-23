// Un fichier de police WOFF 1.0 rendu en TrueType : ses tables décompressées, rangées par nom, alignées sur quatre octets. Un PDF n'inclut que cette forme.
const inflate = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

export async function toTrueType(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 44 || v.getUint32(0) !== 0x774f4646) throw new Error('police : pas un WOFF');
  const tables = [];
  for (let i = 0; i < v.getUint16(12); i++) {
    const at = 44 + i * 20;
    const [offset, packed, length] = [4, 8, 12].map(o => v.getUint32(at + o));
    if (offset + packed > bytes.length) throw new Error('police : table hors du fichier');
    const raw = bytes.subarray(offset, offset + packed);
    const body = packed < length ? await inflate(raw) : raw;
    if (body.length !== length) throw new Error('police : table abîmée');
    tables.push({ tag: v.getUint32(at), sum: v.getUint32(at + 16), body });
  }
  tables.sort((a, b) => a.tag - b.tag);
  const n = tables.length;
  const power = Math.floor(Math.log2(n));
  const out = new Uint8Array(12 + n * 16 + tables.reduce((s, t) => s + Math.ceil(t.body.length / 4) * 4, 0));
  const w = new DataView(out.buffer);
  w.setUint32(0, v.getUint32(4));
  [n, 16 * 2 ** power, power, 16 * (n - 2 ** power)].forEach((x, i) => w.setUint16(4 + i * 2, x));
  let at = 12 + n * 16;
  tables.forEach(({ tag, sum, body }, i) => { [tag, sum, at, body.length].forEach((x, j) => w.setUint32(12 + i * 16 + j * 4, x)); out.set(body, at); at += Math.ceil(body.length / 4) * 4; });
  return out;
}
