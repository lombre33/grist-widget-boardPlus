// Plusieurs personnes à la fois sur un vrai Grist lancé par `BOARD_COMPTES=1 sh test/grist/start-grist.sh` : chacune garde sa session, et passe par l'API comme le ferait un curieux, sans l'écran.
const GRIST = process.env.BOARD_GRIST || 'http://localhost:8484';
const mail = name => `${name}@example.com`;

async function session(name) {
  const jar = new Map();
  const keep = r => { for (const line of r.headers.getSetCookie()) { const [pair] = line.split(';'); const at = pair.indexOf('='); jar.set(pair.slice(0, at), pair.slice(at + 1)); } };
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  keep(await fetch(`${GRIST}/test/login?username=${encodeURIComponent(mail(name))}&name=${name}&password=x&next=&signInSubmitButton=login`, { redirect: 'manual' }));
  const call = async (method, url, body) => {
    const r = await fetch(`${GRIST}/api${url}`, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie() }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    keep(r);
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (error) { /* du texte */ }
    return { ok: r.status === 200, status: r.status, json, text };
  };
  return {
    name, email: mail(name), call, cookies: () => [...jar].map(([k, value]) => ({ name: k, value: decodeURIComponent(value), url: GRIST })),
    // Le port de l'app, réduit à ce que les essais lisent et écrivent. Une table refusée rend null ; un lot refusé rend la raison de Grist.
    rows: async (doc, table) => { const r = await call('GET', `/docs/${doc}/tables/${table}/records`); return r.ok ? r.json.records.map(x => ({ id: x.id, ...x.fields })) : null; },
    apply: async (doc, actions) => { const r = await call('POST', `/docs/${doc}/apply`, actions); return r.ok ? { ok: true, made: r.json.retValues } : { ok: false, why: r.text.slice(0, 300) }; },
  };
}
// Un document neuf de `owner`, partagé : { nom: 'editors' | 'viewers' | 'owners' }.
async function sharedDoc(owner, title, roles) {
  const [org] = (await owner.call('GET', '/orgs')).json;
  const spaces = (await owner.call('GET', `/orgs/${org.id}/workspaces`)).json;
  const space = spaces[0]?.id ?? (await owner.call('POST', `/orgs/${org.id}/workspaces`, { name: 'Essais' })).json;
  const doc = (await owner.call('POST', `/workspaces/${space}/docs`, { name: `${title} ${Date.now()}` })).json;
  const r = await owner.call('PATCH', `/docs/${doc}/access`, { delta: { users: Object.fromEntries(Object.entries(roles).map(([n, role]) => [mail(n), role])) } });
  if (!r.ok) throw new Error(`partage refusé : ${r.text}`);
  return doc;
}
module.exports = { GRIST, mail, session, sharedDoc };
