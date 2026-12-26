// Les vidéos posées par leur lien : reconnaître une adresse YouTube ou Vimeo, et monter celle du lecteur. Pur. Une vidéo n'est pas un type à part : c'est une carte de lien dont l'adresse mène à une vidéo.
// L'adresse du lecteur est toujours remontée d'après l'identifiant relu, jamais prise de ce qui a été collé.
export const SITES = Object.freeze({ youtube: 'YouTube', vimeo: 'Vimeo' });
const ID = { youtube: /^[\w-]{11}$/, vimeo: /^\d{1,12}(?:\/[0-9a-f]{6,20})?$/ };
const LIST = /^[\w-]{12,64}$/; // une playlist de YouTube
const YOUTUBE = /^(?:(?:www\.|m\.|music\.)?youtube\.com|(?:www\.)?youtube-nocookie\.com|youtu\.be)$/;
const VIMEO = /^(?:(?:www\.|player\.)?vimeo\.com)$/;
const LONGEST = 359999;

// « 90 », « 90s », « 1m30s », « 1h2m3s » en secondes.
function seconds(text) {
  const m = /^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(String(text ?? '').toLowerCase());
  return m ? Math.min((Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0), LONGEST) : 0;
}
// La vidéo d'une adresse, ou du code « intégrer » d'un site : { site, id, start }, ou null. Une playlist de YouTube se lit pareil : { site, id: '', list, start: 0 }.
export function parseVideo(value) {
  const text = String(value ?? '').trim();
  const address = (/^<iframe\b[^>]*?\bsrc\s*=\s*["'](.*?)["']/i.exec(text)?.[1] ?? text).replace(/&amp;/g, '&').replace(/^\/\//, 'https://');
  if (!/^https?:\/\/\S+$/i.test(address)) return null;
  let url;
  try { url = new URL(address); } catch (error) { return null; }
  if (url.username || url.password || url.port) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const hash = new URLSearchParams(url.hash.slice(1));
  const time = seconds(url.searchParams.get('t') ?? url.searchParams.get('start') ?? hash.get('t'));
  const list = url.searchParams.get('list') ?? '';
  if (YOUTUBE.test(url.hostname) && (parts[0] === 'playlist' || (parts[0] === 'embed' && parts[1] === 'videoseries'))) return LIST.test(list) ? { site: 'youtube', id: '', list, start: 0 } : null;
  let found = null;
  if (YOUTUBE.test(url.hostname)) found = { site: 'youtube', id: url.hostname === 'youtu.be' ? parts[0] : parts[0] === 'watch' ? url.searchParams.get('v') : ['embed', 'shorts', 'live', 'v'].includes(parts[0]) ? parts[1] : '' };
  else if (VIMEO.test(url.hostname)) {
    const at = parts.findIndex(p => /^\d{1,12}$/.test(p));
    const list = ['showcase', 'album'].includes(parts[0]) ? parts.indexOf('video') + 1 : at; // le numéro d'une liste n'est pas celui d'une vidéo
    const key = url.searchParams.get('h') ?? parts[list + 1] ?? '';
    if (list >= 0 && parts[list]) found = { site: 'vimeo', id: parts[list] + (/^[0-9a-f]{6,20}$/.test(key) ? `/${key}` : '') };
  }
  return found && ID[found.site].test(found.id ?? '') ? { ...found, start: time } : null;
}
export const videoOf = el => (el?.type === 'card' && el.link?.kind === 'url' ? parseVideo(el.link.url) : null);
export function watchUrl({ site, id, list, start }) {
  if (list) return `https://www.youtube.com/playlist?list=${list}`;
  return site === 'youtube' ? `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}` : `https://vimeo.com/${id}${start ? `#t=${start}s` : ''}`;
}
// Le lecteur quand l'app est seule : les deux seules adresses que `frame-src` ouvre (index.html). YouTube sans cookie, Vimeo sans suivi.
export function playerUrl({ site, id, list, start }) {
  if (list) return site === 'youtube' && LIST.test(list) ? `https://www.youtube-nocookie.com/embed/videoseries?list=${list}&autoplay=1&rel=0&playsinline=1` : '';
  if (!ID[site]?.test(id)) return '';
  if (site === 'youtube') return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1${start ? `&start=${start}` : ''}`;
  const [number, key] = id.split('/');
  return `https://player.vimeo.com/video/${number}?autoplay=1&dnt=1${key ? `&h=${key}` : ''}${start ? `#t=${start}s` : ''}`;
}
// La miniature d'une vidéo de YouTube, à une adresse connue d'avance. Celle d'une playlist se demande au site (`listInfoUrl`), qui répond par la miniature de sa première vidéo.
export const thumbUrl = video => (video?.site === 'youtube' && ID.youtube.test(video.id) ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : '');
export const listInfoUrl = ({ list }) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl({ list }))}`;
// Ce que le site répond d'une playlist : son nom et le numéro de sa première vidéo. L'adresse reçue n'est jamais reprise telle quelle.
export function readListInfo(json) {
  const first = /^https:\/\/i\d?\.ytimg\.com\/vi\/([\w-]{11})\//.exec(String(json?.thumbnail_url ?? ''))?.[1] ?? '';
  return { title: typeof json?.title === 'string' ? json.title.slice(0, 200) : '', first };
}
// La carte d'une adresse : grande avec une vignette pour une vidéo, petite pour un autre lien.
export function linkCard(url, more = {}) {
  const video = parseVideo(url);
  return { type: 'card', ...(video ? { w: 400, h: 288 } : { w: 260, h: 84 }), link: { kind: 'url', url: video ? watchUrl(video) : url }, ...more };
}
// L'aperçu d'une page : la carte porte `link.page`, la page elle-même ne se charge que chez la personne qui clique. En https seulement : le navigateur bloque le reste.
export const PAGE = Object.freeze({ w: 480, h: 400, wide: 1280 });
export const canPreview = el => el?.type === 'card' && el.link?.kind === 'url' && /^https:\/\//i.test(el.link.url) && !parseVideo(el.link.url);
export const pageOf = el => (canPreview(el) && el.link.page && el.h >= 140 ? el.link.url : null);
// Une capture collée sur la carte d'un lien ou d'une vidéo en devient l'image : `style.image`, comme pour un élément image.
export const canPicture = el => el?.type === 'card' && el.link?.kind === 'url';
export const pictured = (el, key) => ({ link: { ...el.link, page: undefined }, w: Math.max(el.w, 320), h: Math.max(el.h, 268), style: { image: key } });
export const withPage = (el, on) => (on ? { link: { ...el.link, page: true }, w: Math.max(el.w, PAGE.w), h: Math.max(el.h, PAGE.h) } : { link: { ...el.link, page: undefined }, w: 260, h: 84 });
export const isImageUrl = url => /^https?:\/\/[^?#]+\.(png|jpe?g|gif|webp|avif|svg)(?:[?#]|$)/i.test(url);
