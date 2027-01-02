// The library of Studio Toaster: a Cloudflare Worker that keeps its data in one Durable Object with SQLite (schema.js).
// Nothing is public until Toasty Gear approves it on /admin.
//
//   GET  /apps?before=      what is in the library, newest first      GET /apps/:id   the code      GET /apps/:id/shot   the picture
//   POST /apps              send an app: { name, about, by, kind, code, key, replaces? }
//   POST /status /remove    for whoever has the key of that app       POST /report { id }
//   GET  /admin             the screen for approving                  /admin/apps    its data, with the admin key
//
// Settings: LIBRARY (the Durable Object), ADMIN_KEY (secret, at least 24 characters; until it is set nobody can approve), STUDIO (address of the repository at one commit), ORIGINS (comma separated).
import { adminPage } from './admin.js';
import { SCHEMA } from './schema.js';
const KINDS = ['work', 'live', 'focus', 'home', 'game'], PAGE = 24, DAY = 86400000, PER_DAY = 5, MAX_CODE = 24 * 1024;
const enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const hash = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
class Refuse extends Error { constructor(error, status = 400, more = {}) { super(error); this.status = status; this.body = { error, ...more }; } }

// Things people don't mean to share. The code is public, so this looks at all of it.
const PERSONAL = [
  [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, 'an email address'],
  [/https?:\/\/[^\s'"]*(\/private-|\.ics\b|[?&](api[_-]?key|token|access_token|key|secret|appid|apikey)=(?!\{)[^&'"\s]{6,})/i, 'a private link'],
  [/\b(sk|pk|ghp|gho|xox[abp]|AIza|EAA|Bearer )[-_]?[A-Za-z0-9_-]{16,}/, 'a secret key'],
  [/\b[A-Z]{2}\d{2}[ ]?([A-Z0-9]{4}[ ]?){2,7}[A-Z0-9]{1,4}\b/, 'a bank account number'],
  [/(^|[^\d.])(\+|00)\d{1,3}[ -]?(\(0\))?(\d[ -]?){8,11}(?!\d)/, 'a phone number']
];
export const personal = (code) => (PERSONAL.find(([re]) => re.test(code)) || [])[1] || '';
const line = (v, min, max) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim() : ''; if (s.length < min || s.length > max) throw new Refuse('bad_request'); return s; };
const words = (...all) => { if (all.some((s) => /https?:|www\.|@[\w-]+\.|\b[\w-]+\.(com|net|org|nl|io|shop|xyz)\b/i.test(s))) throw new Refuse('words'); };
const hostsOf = (code) => [...new Set([...code.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()))].slice(0, 20);

async function json(req) {
  if (+req.headers.get('content-length') > 200000) throw new Refuse('big', 413);
  const t = await req.text(); if (t.length > 200000) throw new Refuse('big', 413);
  try { const d = JSON.parse(t); if (d && typeof d === 'object') return d; } catch { /* below */ } throw new Refuse('bad_request');
}
// Who sends something, without keeping who it is: changes every day and can't be turned back into an address.
const sender = async (req, env) => {
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SALT), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(Math.floor(Date.now() / DAY) + '|' + (req.headers.get('cf-connecting-ip') || '')))).slice(0, 32);
};
const owned = async (env, d) => { if (typeof d?.id !== 'string' || typeof d?.key !== 'string') throw new Refuse('bad_request'); return env.DB.prepare('SELECT id, state FROM apps WHERE id = ? AND key_hash = ?').bind(d.id, await hash(d.key)).first(); };
const drop = (env, id) => env.DB.batch([env.DB.prepare('DELETE FROM apps WHERE id = ?').bind(id), env.DB.prepare('DELETE FROM reports WHERE app = ?').bind(id)]);

async function send(req, env) {
  const d = await json(req), name = line(d.name, 2, 24), about = line(d.about, 5, 200), by = line(d.by, 2, 24), code = d.code;
  if (!KINDS.includes(d.kind) || typeof code !== 'string' || !/\bapp\s*\(/.test(code) || typeof d.key !== 'string' || !/^[0-9a-f-]{36}$/.test(d.key)) throw new Refuse('bad_request');
  if (enc.encode(code).length > MAX_CODE) throw new Refuse('big', 413);
  words(name, about, by); if (/toasty\s*gear/i.test(by)) throw new Refuse('words');
  const what = personal(code); if (what) throw new Refuse('personal', 400, { what });
  let replaces = ''; if (d.replaces) replaces = (await owned(env, d.replaces))?.id || '';
  const who = await sender(req, env), now = Date.now(), same = await hash(code.replace(/\s+/g, ' ').trim());
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM apps WHERE sender = ? AND sent_at > ?').bind(who, now - DAY).first(); if (today.n >= PER_DAY) throw new Refuse('limit', 429);
  if (await env.DB.prepare("SELECT id FROM apps WHERE code_hash = ? AND state != 'no' AND id != ?").bind(same, replaces).first()) throw new Refuse('known', 409);
  // A new version of one that was still waiting takes its place. A live one stays until the new version is approved.
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16), old = replaces && await env.DB.prepare('SELECT state, replaces FROM apps WHERE id = ?').bind(replaces).first();
  if (old && old.state === 'waiting') { await drop(env, replaces); replaces = old.replaces; }
  await env.DB.prepare('INSERT INTO apps (id, key_hash, name, about, maker, kind, code, code_hash, uses_keys, hosts, replaces, sender, sent_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, await hash(d.key), name, about, by, d.kind, code, same, /\bkeys\s*\.\s*(send|media)\b|\bkeys\s*\[/.test(code) ? 1 : 0, hostsOf(code).join(' '), replaces, who, now).run();
  return { id };
}
async function list(url, env) {
  const before = +url.searchParams.get('before') || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare("SELECT id, name, about, maker AS by, kind, uses_keys AS keys, live_at FROM apps WHERE state = 'live' AND live_at < ? ORDER BY live_at DESC LIMIT ?").bind(before, PAGE + 1).all();
  const page = results.slice(0, PAGE); return { apps: page.map(({ live_at, keys, ...a }) => ({ ...a, keys: !!keys })), more: results.length > PAGE ? String(page.at(-1).live_at) : '' };
}
async function admin(req, env, path) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 24) throw new Refuse('not_ready', 503);
  const given = (req.headers.get('authorization') || '').replace(/^Bearer /, ''); if ((await hash(given)) !== (await hash(env.ADMIN_KEY))) throw new Refuse('key', 401);
  if (req.method === 'GET') return { apps: (await env.DB.prepare("SELECT id, state, name, about, maker AS by, kind, code, uses_keys AS keys, hosts, replaces, sent_at AS sent, (SELECT COUNT(*) FROM reports WHERE app = apps.id) AS reports FROM apps WHERE state IN ('waiting', 'live') ORDER BY state DESC, sent_at DESC LIMIT 200").all()).results };
  const id = path.split('/')[3], d = await json(req), a = await env.DB.prepare('SELECT * FROM apps WHERE id = ?').bind(id).first(); if (!a) throw new Refuse('gone', 404);
  if (d.do === 'no') await env.DB.batch([env.DB.prepare("UPDATE apps SET state = 'no', code = '', shot = '', sender = '' WHERE id = ?").bind(id), env.DB.prepare('DELETE FROM reports WHERE app = ?').bind(id)]);
  else if (d.do === 'fine') await env.DB.prepare('DELETE FROM reports WHERE app = ?').bind(id).run();
  else if (d.do === 'yes') {
    if (!KINDS.includes(d.kind) || !/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(d.shot || '') || d.shot.length > 120000) throw new Refuse('bad_request');
    // One moment later than the newest, so the order, and the pages, never have two at the same time.
    const top = (await env.DB.prepare('SELECT MAX(live_at) AS t FROM apps').first()).t || 0;
    await env.DB.batch([env.DB.prepare("UPDATE apps SET state = 'live', name = ?, about = ?, maker = ?, kind = ?, shot = ?, sender = '', replaces = '', live_at = ? WHERE id = ?").bind(line(d.name, 2, 24), line(d.about, 5, 200), line(d.by, 2, 24), d.kind, d.shot, a.live_at || Math.max(Date.now(), top + 1), id), ...(a.replaces ? [env.DB.prepare('DELETE FROM apps WHERE id = ?').bind(a.replaces), env.DB.prepare('DELETE FROM reports WHERE app = ?').bind(a.replaces)] : [])]);
  } else throw new Refuse('bad_request');
  return { ok: true };
}

const library = {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname, origin = req.headers.get('origin'), ok = (env.ORIGINS || '').split(',').includes(origin);
    const head = { 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...(ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : {}) };
    const give = (d, status = 200, more = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...head, ...more } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    try {
      if (req.method === 'GET') {
        if (path === '/apps') return give(await list(url, env), 200, { 'Cache-Control': 'public, max-age=60' });
        if (path === '/admin') return adminPage(env.STUDIO);
        if (path === '/admin/apps') return give(await admin(req, env, path));
        const m = /^\/apps\/([0-9a-f]{16})(\/shot)?$/.exec(path), a = m && await env.DB.prepare("SELECT code, shot FROM apps WHERE id = ? AND state = 'live'").bind(m[1]).first(); if (!a) throw new Refuse('gone', 404);
        if (!m[2]) return give({ code: a.code });
        const [, type, data] = /^data:(image\/\w+);base64,(.+)$/.exec(a.shot); return new Response(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600', ...head } });
      }
      if (req.method !== 'POST') throw new Refuse('gone', 404);
      if (path.startsWith('/admin/apps/')) return give(await admin(req, env, path));
      if (!ok) throw new Refuse('origin', 403);
      if (path === '/apps') return give(await send(req, env));
      if (path === '/status') {
        const d = await json(req), states = {}; for (const x of (Array.isArray(d.apps) ? d.apps : []).slice(0, 50)) states[String(x?.id).slice(0, 40)] = (await owned(env, x))?.state || 'gone'; return give({ states });
      }
      if (path === '/remove') { const a = await owned(env, await json(req)); if (a) await drop(env, a.id); return give({ ok: true }); }
      if (path === '/report') {
        const d = await json(req), a = await env.DB.prepare("SELECT id FROM apps WHERE id = ? AND state = 'live'").bind(String(d.id)).first(); if (a) await env.DB.prepare('INSERT OR IGNORE INTO reports (app, sender, at) VALUES (?, ?, ?)').bind(a.id, await sender(req, env), Date.now()).run(); return give({ ok: true });
      }
      throw new Refuse('gone', 404);
    } catch (e) { if (e instanceof Refuse) return give(e.body, e.status); console.error(e); return give({ error: 'failed' }, 500); }
  }
};

// The few calls used above, on the SQLite of the Durable Object.
class Query {
  constructor(sql, text, values = []) { Object.assign(this, { sql, text, values }); }
  bind(...v) { return new Query(this.sql, this.text, v); }
  rows() { return this.sql.exec(this.text, ...this.values).toArray(); }
  async first() { return this.rows()[0] || null; }
  async all() { return { results: this.rows() }; }
  async run() { this.rows(); }
}
export class Library {
  constructor(ctx, env) {
    const sql = ctx.storage.sql; for (const q of SCHEMA) sql.exec(q);
    sql.exec("INSERT OR IGNORE INTO settings (name, value) VALUES ('salt', ?)", crypto.randomUUID() + crypto.randomUUID());
    this.env = { ...env, SALT: sql.exec("SELECT value FROM settings WHERE name = 'salt'").one().value, DB: { prepare: (t) => new Query(sql, t), batch: async (all) => ctx.storage.transactionSync(() => { all.forEach((q) => q.rows()); }) } };
  }
  fetch(req) { return library.fetch(req, this.env); }
}
export default { fetch: (req, env) => env.LIBRARY.get(env.LIBRARY.idFromName('library')).fetch(req) };
