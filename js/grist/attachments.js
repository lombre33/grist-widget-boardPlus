// Ce que l'app demande au serveur du document plutôt qu'à l'API des widgets : la photo d'une personne, le dépôt d'un PDF, et quelques colonnes d'une table dont les autres pèsent des dizaines de Mo. L'app appelle le serveur du document avec le jeton que Grist lui donne, et seulement si la politique de la page nomme ce
// serveur (`connect-src`, index.html) : ailleurs, la photo laisse place aux initiales, le dépôt dit pourquoi il est grisé et la table se lit entière.
const IMAGE = /^image\/(png|jpeg|gif|webp|avif)$/;
const MOST = 10 * 1024 * 1024;
const originOf = url => { try { return new URL(url).origin; } catch (error) { return null; } };
// Les serveurs que la politique de la page laisse appeler, sans chemin ni étoile.
export function allowedOrigins(doc = globalThis.document) {
  const policy = doc?.querySelector?.('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '';
  const directive = policy.split(';').map(part => part.trim().split(/\s+/)).find(([name]) => name === 'connect-src') ?? [];
  return directive.slice(1).filter(source => /^https?:\/\/[^*/]+$/.test(source));
}
// Le numéro de la première pièce jointe d'une cellule, et la cellule avec une pièce de plus.
export const firstOf = cell => (Array.isArray(cell) && cell[0] === 'L' && Number.isInteger(cell[1]) ? cell[1] : null);
export const withFile = (cell, id) => ['L', ...(Array.isArray(cell) && cell[0] === 'L' ? cell.slice(1) : []), id];

export function createAttachments({ api, doc = globalThis.document, fetcher = globalThis.fetch?.bind(globalThis) }) {
  // L'adresse de l'API du document et le jeton ; null quand le serveur n'est pas de ceux que la page peut appeler, ou que Grist refuse le jeton.
  async function access(readOnly) {
    try {
      const given = await api.getAccessToken({ readOnly });
      const base = String(given?.baseUrl ?? '').replace(/\/+$/, '');
      return base && typeof given.token === 'string' && allowedOrigins(doc).includes(originOf(base)) ? { base, auth: encodeURIComponent(given.token) } : null;
    } catch (error) { return null; }
  }
  return {
    // Quelques colonnes d'une table, sans les autres (l'API des widgets ne sait lire qu'une table entière) : [{ id, … }], ou null si le serveur ne se joint pas ou refuse (règles d'accès du document).
    async columns(table, ids) {
      if (![table, ...ids].every(name => /^\w+$/.test(name))) return null;
      const to = await access(true);
      if (!to) return null;
      try {
        const answer = await fetcher(`${to.base}/sql?auth=${to.auth}&q=${encodeURIComponent(`select ${['id', ...ids].map(id => `"${id}"`).join(', ')} from "${table}"`)}`, { credentials: 'omit' });
        const { records } = answer?.status === 200 ? await answer.json() : {};
        return Array.isArray(records) ? records.map(r => r.fields) : null;
      } catch (error) { return null; }
    },
    async reachable() { return Boolean(await access(true)); },
    // Une image, en Blob ; null si elle ne se lit pas ou n'en est pas une.
    async read(id) {
      const to = await access(true);
      if (!to) return null;
      const answer = await fetcher(`${to.base}/attachments/${id}/download?auth=${to.auth}`, { credentials: 'omit' });
      if (answer?.status !== 200) return null;
      const blob = await answer.blob();
      return IMAGE.test(blob.type) && blob.size <= MOST ? blob : null;
    },
    // Dépose un fichier dans le document et rend son numéro. `X-Requested-With` : sans lui, Grist refuse l'envoi venu d'une autre origine.
    async upload(file, name) {
      const to = await access(false);
      if (!to) throw new Error('attachments: host');
      const form = new FormData();
      form.append('upload', file, name);
      const answer = await fetcher(`${to.base}/attachments?auth=${to.auth}`, { method: 'POST', body: form, credentials: 'omit', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      const ids = answer?.status === 200 ? await answer.json() : null;
      if (!Number.isInteger(ids?.[0])) throw new Error(`attachments: ${answer?.status ?? 'refused'}`);
      return ids[0];
    },
  };
}
