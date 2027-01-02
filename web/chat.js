// Studio Toaster as chats: one chat for each idea, with everything that was said, every version that was made, and what went wrong.
// This file keeps the chats in this browser and draws them; cloud.js keeps them in the account of who is signed in; studio.js decides what happens.
//
// A chat is also its app: { id, own, kind: 'app' | 'part', name, about, code, saved, filled, v, at, talk }. talk is a list of
//   { who: 'you', text }                        the person
//   { who: 'us', text }                         an answer without a new version
//   { who: 'app', name, text, code, shot }      a version of the app or add-on. v in the chat is the `at` of the one in use
//   { who: 'note', text, bad, good, act }       what happened on the page or on the Playdeck
// each with `at`, the time in milliseconds, which is also its id.
import { sent } from './cloud.js';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined && k !== '')); return e; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('studio-' + k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem('studio-' + k, JSON.stringify(v)); return true; } catch { return false; } };
const VERSIONS = 8, LINES = 80;
export const versions = (c) => (c.talk || []).filter((t) => t.who === 'app');
export const current = (c) => versions(c).find((t) => t.at === c.v) || versions(c).at(-1);
export const title = (t, n) => { t = short(t, n); return t.charAt(0).toUpperCase() + t.slice(1); };
export const short = (t, n = 28) => { t = t.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const cut = t.slice(0, n); return (cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut) + '…'; };
const clock = (at) => { const d = new Date(at), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' }); };
let last = 0;
const stamp = () => (last = Math.max(Date.now(), last + 1));

// An app from before there were chats, or made on a page without them, as a chat.
function fromApp(a) {
    const at = +String(a.id).slice(3) || stamp(), asked = a.messages?.find((m) => m.role === 'user')?.content || '', words = asked.replace(/^(My idea|Change this): /, '');
    return { ...a, messages: undefined, setup: undefined, kind: 'app', at, v: at + 1, talk: [...(!asked ? [] : /^The app works, but its live data/.test(asked) ? [{ who: 'note', text: 'The live data didn’t fit, so the app was repaired.', at }] : [{ who: 'you', text: words, at }]), { who: 'app', name: a.name, text: a.about, code: a.code, at: at + 1 }] };
}

// inUse: chats that stay whole when the browser is full. changed: something was kept, so the account can get it too.
export function store({ inUse = () => false, changed = () => {} } = {}) {
  let all = read('chats', []), me = '';
  const known = read('chats-from', []), apps = read('apps', []).filter((a) => a.code), has = (a) => all.some((c) => c.id === a.id);
  // This page once kept 30 chats and let the oldest go. Whoever had that many gets those apps back, one time.
  const back = !read('chats-back', 0) && all.length >= 30, old = apps.filter((a) => !has(a) && (back || !known.includes(a.id)));
  const mine = (who) => all.filter((c) => !c.who || !who || c.who === who);
  const chats = {
    full: false,
    get all() { return mine(me); },
    set me(who) { me = who; },
    mine, find: (id) => all.find((c) => c.id === id),
    make: (c) => { const n = { own: true, kind: 'app', name: '', about: '', code: '', saved: '', talk: [], ...c, id: 'my-' + stamp(), at: stamp() }; all = [n, ...all]; return n; },
    say: (c, t) => {
      c.talk ??= []; const before = c.talk.at(-1);
      if (t.who === 'note' && before?.who === 'note' && before.text === t.text) before.at = stamp(); else c.talk.push({ ...t, at: stamp() });
      c.at = last; if (c.talk.length > LINES) c.talk.splice(1, c.talk.length - LINES);
      if (c.own) { all = [c, ...all.filter((x) => x !== c)]; chats.keep(); } return c.talk.at(-1);
    },
    // Deleting is for every device, so the account has to hear about it.
    remove: (c) => { write('chats-gone', [...read('chats-gone', []), [c.who || '', c.id]]); chats.drop(c); chats.keep(); },
    goneIds: (who) => read('chats-gone', []).filter(([w]) => !w || w === who).map(([, id]) => id),
    goneDone: (who, id) => write('chats-gone', read('chats-gone', []).filter(([w, x]) => x !== id || (w && w !== who))),
    drop: (c) => { all = all.filter((x) => x !== c); },
    add: (c) => { all.push(c); },
    keep: () => { const ok = chats.store(); changed(); return ok; },
    // The browser gives a site about 5 MB. When that is full, chats that are safe in the account leave this browser first and come
    // back when they are opened. Without an account the oldest versions that aren't in use go. A whole app never goes.
    store: () => {
      const light = (t) => { delete t.code; delete t.shot; }, spare = (c) => versions(c).filter((t) => t.code && t !== current(c));
      all.sort((a, b) => b.at - a.at); all.forEach((c) => spare(c).slice(0, -(VERSIONS - 1)).forEach(light));
      for (;;) {
        if (write('chats', all)) { chats.full = false; return true; }
        const old = [...all].reverse(), safe = old.filter((c) => !c.far && sent(c) && !inUse(c)).slice(0, 5);
        if (safe.length) { for (const c of safe) { c.shot = current(c)?.shot; delete c.talk; delete c.code; delete c.saved; c.far = true; } continue; }
        const c = old.find((x) => spare(x).length); if (!c) { chats.full = true; return false; } light(spare(c)[0]);
      }
    }
  };
  // Another tab of this page: take over what it did, so the two don't undo each other.
  addEventListener('storage', (e) => {
    if (e.key !== 'studio-chats' || !e.newValue) return; let now, was; try { now = JSON.parse(e.newValue); was = JSON.parse(e.oldValue || '[]'); } catch { return; }
    for (const c of was) if (!now.some((x) => x.id === c.id)) { const x = chats.find(c.id); if (x && !inUse(x)) chats.drop(x); }
    for (const c of now) { const x = chats.find(c.id); if (!x) all.push(c); else if (!inUse(x) && !c.far && (c.at > x.at || (c.rev || 0) > (x.rev || 0))) Object.assign(x, c); }
    all.sort((a, b) => b.at - a.at);
  });
  all.push(...old.map(fromApp));
  if (old.length) { if (chats.store()) write('chats-from', [...new Set([...known, ...old.map((a) => a.id)])]); }
  write('chats-back', 1);
  return chats;
}

// What Claude gets: the idea and the conversation in a few lines, the version in use, and the new words. Not every old version: that would cost a lot and add little.
export function history(c, words, asIs) {
  const you = c.talk.filter((t) => t.who === 'you'), v = c.code && current(c), before = c.talk.slice(0, -1), lines = [];
  let room = c.kind === 'part' ? 1200 : 2600;
  for (const t of [...before].reverse()) {
    if (t === you[0]) continue;
    const line = '- ' + ({ you: 'Person: ', us: 'You: ', app: 'You made a version: ', note: 'Page: ' })[t.who] + short(t.text, 400); room -= line.length; if (room < 0) break; lines.unshift(line);
  }
  const idea = 'My idea: ' + (you[0]?.text || `${c.name}. ${c.about}`), so = lines.length ? '\n\nWhat was said after that:\n' + lines.join('\n') : '';
  if (!v) return [{ role: 'user', content: you.length > 1 ? `${idea}${so}\n\n${words}` : idea }];
  const back = v !== versions(c).at(-1) ? '\n(The person went back to this earlier version. Go on from here.)' : '';
  return [{ role: 'user', content: idea + so }, asIs(v), { role: 'user', content: words + back }];
}

// Draws one chat. `on` has what the buttons do: show(version), again(), act(name), start(example), kind(which).
export function view({ log, list, on }) {
  const button = (text, run, cls = 'btn line') => { const b = el('button', { type: 'button', className: cls, textContent: text }); b.onclick = run; return b; };
  const picture = (shot) => shot ? el('img', { src: shot, alt: '', width: 80, height: 60 }) : el('i', { className: 'shot' });
  function row(c, t) {
    if (t.who === 'you') return el('div', { className: 'me' }, el('p', { textContent: t.text }));
    if (t.who === 'us') return el('div', { className: 'us' }, el('p', { textContent: t.text }));
    if (t.who === 'app') {
      const n = versions(c).indexOf(t) + 1, using = t === current(c) && on.shown(c), card = el('button', { type: 'button', className: 'version', disabled: using || !t.code });
      card.append(t.shot || c.own ? picture(t.shot) : '', el('span', {}, el('b', { textContent: t.name }), el('small', { textContent: (c.own ? `Version ${n}. ` : '') + (using ? (c.kind === 'part' ? 'You’re looking at this one' : 'On the screen now') : t.code ? 'Show this one' : 'Not kept anymore') })));
      card.onclick = () => on.show(c, t); return el('div', { className: 'us' }, el('p', { textContent: t.text }), card);
    }
    const acts = [t.again && button('Try again', on.again), ...(t.acts || []).map(([text, run]) => button(text, run)), t.lighter && button('Make the app lighter', on.lighter), t.plans && el('a', { className: 'btn line', href: '#plans', textContent: 'See plans' }), t.plans && on.login && el('a', { className: 'btn line', href: on.login(), textContent: 'Sign in' })].filter(Boolean);
    return el('div', { className: 'tip' + (t.bad ? ' bad' : t.good ? ' good' : '') }, el('p', { textContent: t.text }), t.fine ? el('small', { textContent: t.fine }) : null, acts.length ? el('div', { className: 'acts' }, ...acts) : null);
  }
  return {
    row,
    chat(c, extra, move) {
      const down = move || log.scrollHeight - log.scrollTop - log.clientHeight < 60, talk = c?.talk || [];
      // Buttons under a problem only make sense while it is the latest thing.
      const rows = talk.map((t, i) => row(c, t.who === 'note' && i < talk.length - 1 ? { ...t, again: false, plans: false, lighter: false } : t));
      log.replaceChildren(...rows, ...extra);
      if (!down) return;
      // Long steps under the last answer: keep that answer in sight.
      if (!c) { log.scrollTop = 0; return; }
      const main = rows.at(-1), under = extra.length && main ? main.offsetTop - 14 : Infinity; log.scrollTop = Math.min(under, log.scrollHeight - log.clientHeight);
    },
    list(all, now, busy) {
      list.replaceChildren(...all.map((c) => {
        const open = el('button', { type: 'button', className: 'open' }, picture(c.far ? c.shot : current(c)?.shot), el('span', {}, el('b', { textContent: c.name }), el('small', { textContent: busy === c ? 'Working on it…' : c.unread ? 'Ready to see' : clock(c.at) }))), off = el('button', { type: 'button', className: 'off', textContent: '×', title: 'Delete this chat' });
        off.setAttribute('aria-label', 'Delete ' + c.name); if (c === now) open.setAttribute('aria-current', 'true'); open.onclick = () => on.open(c); off.disabled = busy === c;
        off.onclick = () => { if (off.dataset.sure) return on.remove(c); off.dataset.sure = 1; off.textContent = 'Delete?'; setTimeout(() => { delete off.dataset.sure; off.textContent = '×'; }, 3000); };
        return el('li', { className: (busy === c ? 'busy' : c.unread ? 'unread' : '') }, open, off);
      }));
    },
    el, button
  };
}
