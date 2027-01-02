// Keeps the chats of a signed-in customer in their shop account, so every app is there on every device.
// The browser stays the first place: this file sends what changed, gets what other devices changed, and puts the two together.
// Accounts and keys someone connected (`filled`) are never sent. On another device they connect once more.
//
// In a chat: rev is the version the server has, sum and kept say what was sent, who is the customer it belongs to.
// far means this browser was full: the chat is only in the account, and comes back when it is opened.
const hash = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const body = (c) => ({ kind: c.kind, name: c.name, about: c.about, code: c.code, v: c.v, at: c.at, talk: c.talk });
export const sent = (c) => !!c.rev && c.sum === hash(JSON.stringify(body(c)));

// What was said on both sides, in order. A version that still has its code wins from the same one without.
function together(a = [], b = []) {
  const all = new Map(); for (const t of [...a, ...b]) { const k = t.at + t.who, x = all.get(k); if (!x || (!x.code && t.code)) all.set(k, t); }
  return [...all.values()].sort((x, y) => x.at - y.at);
}

// api: the address. headers: the sign-in. inUse: chats that must not be replaced right now. changed(list): something new to draw.
export function cloud({ api, headers, renew, chats, inUse, changed }) {
  const on = { me: '', state: 'local' }; let going = null, timer = 0, later = false, looked = 0;
  async function call(path, data, again) {
    const h = await headers(data ? { 'Content-Type': 'application/json' } : {}), token = h['X-Toaster-Token']; on.me = token ? token.split('.')[0] : '';
    if (!token) throw new Error('signed out');
    const r = await fetch(api + '/chats' + path, { headers: h, ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}) });
    if (r.status === 401 && !again) { renew(); return call(path, data, true); }   // the sign-in is good for six hours
    const d = await r.json(); if (!r.ok && r.status !== 409) throw new Error(d.error || r.status); return d;
  }
  function take(c, d) {   // what the account has is newer, and nothing changed here
    Object.assign(c, d.chat, { rev: d.rev, who: on.me }); delete c.far; c.sum = hash(JSON.stringify(body(c))); c.kept = hash(c.saved || '');
  }
  function merge(c, d) {  // both changed: the last one to change decides what is in use, and nothing that was said gets lost
    const mine = { ...body(c), saved: c.saved }, newer = d.chat.at > c.at ? d.chat : mine;
    Object.assign(c, newer, { talk: together(mine.talk, d.chat.talk), rev: d.rev, who: on.me }); c.sum = '';
  }
  function got(d, fresh) {
    const c = chats.find(d.id); if (chats.goneIds(on.me).includes(d.id)) return;
    if (d.gone) { if (c && !inUse(c)) { chats.drop(c); fresh.push(c); } return; }
    if (!c) { const n = { id: d.id, own: true }; take(n, d); chats.add(n); fresh.push(n); } else if (c.far || sent(c)) { take(c, d); fresh.push(c); } else { merge(c, d); fresh.push(c); }
  }
  async function pull(fresh) {
    const list = (await call('')).chats, ask = [];
    for (const r of list) { const c = chats.find(r.id); if (chats.goneIds(on.me).includes(r.id)) continue; if (r.gone) got(r, fresh); else if (!c || (c.rev !== r.rev && !(c.far && !inUse(c)))) ask.push(r.id); }
    for (let i = 0; i < ask.length; i += 10) for (const d of (await call('?ids=' + ask.slice(i, i + 10).join())).chats) got(d, fresh);
    looked = Date.now();
  }
  async function push(all, fresh) {
    for (const id of chats.goneIds(on.me)) {
      let d = await call('', { id, base: 0, gone: true }); if (d.error) d = await call('', { id, base: d.rev, gone: true });
      if (!d.error || d.gone) chats.goneDone(on.me, id);
    }
    let failed = 0;
    for (const c of chats.mine(on.me)) {
      if (c.far || !c.talk || (sent(c) && (!all || c.kept === hash(c.saved || '')))) continue;
      for (let i = 0; i < 3; i++) {
        const b = body(c), sum = hash(JSON.stringify(b)), saved = c.saved || ''; let d;
        try { d = await call('', { id: c.id, base: c.rev || 0, chat: { ...b, saved } }); } catch (e) { if (!/too_big|full|bad_request/.test(e.message)) throw e; failed++; break; }   // one chat that doesn't fit doesn't stop the others
        if (!chats.find(c.id)) break;
        if (!d.error) { Object.assign(c, { rev: d.rev, sum, kept: hash(saved), who: on.me }); break; }
        if (d.gone && inUse(c)) { c.rev = d.rev; continue; }   // deleted elsewhere while someone goes on with it here: it stays
        if (d.gone) { got(d, fresh); break; } merge(c, d); fresh.push(c);
      }
    }
    return failed;
  }
  // One round at a time. all: also what an app remembers, like a high score, which changes too often to send each time.
  function sync(all) {
    clearTimeout(timer); timer = 0; if (going) { later = true; return going; }
    return (going = (async () => {
      const fresh = []; let failed = 0;
      try { if (Date.now() - looked > (all ? 20000 : 300000)) await pull(fresh); failed = await push(all, fresh); on.state = failed ? 'failed' : 'saved'; }
      catch (e) { on.state = on.me ? 'failed' : 'local'; if (on.me) timer = setTimeout(sync, 60000); }
      chats.store(); going = null; changed(fresh); if (later) { later = false; soon(); }
    })());
  }
  function soon() { if (!timer) timer = setTimeout(sync, 3000); }
  document.addEventListener('visibilitychange', () => { if (on.state !== 'local') sync(true); });
  return Object.assign(on, { sync, soon, fetch: async (c) => { const [d] = (await call('?ids=' + c.id)).chats; if (!d || d.gone) throw new Error('gone'); take(c, d); chats.store(); } });
}
