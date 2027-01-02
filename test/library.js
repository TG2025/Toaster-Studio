// The library server, on a local copy of Cloudflare: node test/library.js (npm install --no-save miniflare@4 first)
const { Miniflare } = require('miniflare'), fs = require('fs'), path = require('path'), at = (p) => path.join(__dirname, '..', p);
const SHOP = 'https://www.toastygear.com', KEY = 'test-key-for-the-library-0123456789';
(async () => {
  const mf = new Miniflare({ modules: ['library/worker.js', 'library/admin.js'].map((p) => ({ type: 'ESModule', path: at(p) })), modulesRoot: at('library'), compatibilityDate: '2026-08-01', d1Databases: ['DB'], bindings: { ADMIN_KEY: KEY, STUDIO: 'https://cdn.jsdelivr.net/gh/TG2025/Toaster-Studio@x', ORIGINS: SHOP } });
  const db = await mf.getD1Database('DB'); for (const q of fs.readFileSync(at('library/schema.sql'), 'utf8').replace(/^--.*$/gm, '').split(';')) if (q.trim()) await db.prepare(q).run();
  let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? 'ok    ' : 'FAIL  ') + t); };
  const call = async (p, data, h = {}, ip = '1.1.1.1') => { const r = await mf.dispatchFetch('http://x' + p, { method: data ? 'POST' : 'GET', headers: { Origin: SHOP, 'CF-Connecting-IP': ip, 'Content-Type': 'application/json', ...h }, body: data && JSON.stringify(data) }); return { s: r.status, d: /json/.test(r.headers.get('content-type')) ? await r.json() : await r.arrayBuffer(), h: r.headers }; };
  const me = { Authorization: 'Bearer ' + KEY }, uuid = () => crypto.randomUUID(), shot = 'data:image/png;base64,iVBORw0KGgo=';
  const make = (n, more = {}) => ({ name: 'App ' + n, about: 'A small test app', by: 'Sam', kind: 'game', code: `app({name:"a${n}",draw:function(){screen.clear()}})`, key: uuid(), ...more });
  const yes = (id, a) => call('/admin/apps/' + id, { do: 'yes', name: a.name, about: a.about, by: a.by, kind: a.kind, shot }, me);
  const a = make(1), r = await call('/apps', a); say(r.s === 200, 'takes an app');
  say((await call('/apps')).d.apps.length === 0 && (await call('/apps/' + r.d.id)).s === 404, 'a waiting app is not public');
  say((await call('/admin/apps')).s === 401 && (await call('/admin/apps/' + r.d.id, { do: 'yes' })).s === 401 && (await call('/admin/apps', null, { Authorization: 'Bearer x' })).s === 401, 'approving needs the key');
  say((await yes(r.d.id, a)).s === 200, 'approves'); const l = (await call('/apps')).d; say(l.apps.length === 1 && l.apps[0].by === 'Sam' && !('code' in l.apps[0]), 'an approved app is in the list');
  say((await call('/apps/' + r.d.id)).d.code === a.code && (await call(`/apps/${r.d.id}/shot`)).h.get('content-type') === 'image/png', 'gives the code and the picture');
  say((await call('/status', { apps: [{ id: r.d.id, key: a.key }, { id: r.d.id + 'x', key: a.key }] })).d.states[r.d.id] === 'live', 'tells the maker');
  say((await call('/apps', make(1))).d.error === 'known', 'refuses the same app twice');
  const b = make(2, { replaces: { id: r.d.id, key: a.key } }), r2 = await call('/apps', b); say((await call('/apps')).d.apps[0].id === r.d.id, 'the old version stays until the new one is approved');
  await yes(r2.d.id, b); const l2 = (await call('/apps')).d.apps; say(l2.length === 1 && l2[0].id === r2.d.id, 'then the new one takes its place');
  const c = make(3, { replaces: { id: r2.d.id, key: uuid() } }), r3 = await call('/apps', c); await yes(r3.d.id, c); say((await call('/apps')).d.apps.length === 2, 'nobody replaces an app of someone else');
  await call('/remove', { id: r2.d.id, key: uuid() }); say((await call('/apps')).d.apps.length === 2, 'nobody removes an app of someone else'); await call('/remove', { id: r2.d.id, key: b.key }); say((await call('/apps')).d.apps.length === 1 && (await call('/apps/' + r2.d.id)).s === 404, 'the maker removes it');
  for (const ip of ['2.2.2.2', '2.2.2.2', '3.3.3.3']) await call('/report', { id: r3.d.id }, {}, ip); say((await call('/admin/apps', null, me)).d.apps.find((x) => x.id === r3.d.id).reports === 2, 'counts a report once for each person');
  await call('/admin/apps/' + r3.d.id, { do: 'no' }, me); say((await call('/apps')).d.apps.length === 0 && (await db.prepare('SELECT code FROM apps WHERE id = ?').bind(r3.d.id).first()).code === '', 'takes an app out, and forgets its code');
  const leak = async (x) => (await call('/apps', make(9, { code: `app({draw:function(){var a=${JSON.stringify(x)}}})` }), {}, '4.4.4.4')).d;
  for (const [x, w] of [['sam@example.com', 'an email address'], ['https://calendar.google.com/calendar/ical/x/private-abc123/basic.ics', 'a private link'], ['https://api.x.com/v1?apikey=abcdef12345', 'a private link'], ['sk-' + 'x1'.repeat(14), 'a secret key'], ['NL91 ABNA 0417 1643 00', 'a bank account number'], ['+31 6 12345678', 'a phone number']]) say((await leak(x)).what === w, 'refuses ' + w);
  say((await call('/apps', make(9, { code: 'app({draw:function(){net.get("https://api.x.com/v1?apikey={key}")}})' }), {}, '5.5.5.5')).s === 200, 'a key that is filled in later is fine');
  for (const f of fs.readdirSync(at('examples')).filter((x) => x.endsWith('.js'))) { const d = (await call('/apps', make(0, { code: fs.readFileSync(at('examples/' + f), 'utf8') }), {}, '6.6.6.' + f)); say(d.s === 200, 'no false alarm on ' + f + (d.d.what ? ': ' + d.d.what : '')); }
  say((await call('/apps', make(8, { about: 'Buy it on www.shop.com' }), {}, '7.7.7.7')).d.error === 'words' && (await call('/apps', make(8, { by: 'Toasty Gear' }), {}, '7.7.7.7')).d.error === 'words', 'no links, and nobody else is Toasty Gear');
  say((await call('/apps', make(8, { kind: 'x' }))).s === 400 && (await call('/apps', make(8, { code: 'app(' + ' '.repeat(25000) }))).s === 413 && (await call('/apps', make(8, { name: 5 }))).s === 400, 'refuses nonsense');
  say((await call('/apps', make(8), { Origin: 'https://evil.example' })).s === 403, 'only from the shop');
  let last; for (let i = 20; i < 26; i++) last = await call('/apps', make(i), {}, '8.8.8.8'); say(last.s === 429, 'five a day');
  for (let i = 0; i < 30; i++) { const x = make(100 + i), y = await call('/apps', x, {}, '9.9.9.' + i); await yes(y.d.id, x); } const p1 = (await call('/apps')).d, p2 = (await call('/apps?before=' + p1.more)).d; say(p1.apps.length === 24 && p2.apps.length === 6 && !p2.more && new Set([...p1.apps, ...p2.apps].map((x) => x.id)).size === 30, 'pages without doubles');
  const page = await mf.dispatchFetch('http://x/admin'); say(page.status === 200 && /frame-ancestors 'none'/.test(page.headers.get('content-security-policy')), 'the approval screen');
  await mf.dispose(); process.exit(bad ? 1 : 0);
})();
