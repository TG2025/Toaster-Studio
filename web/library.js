// The library under the Studio: apps to try, from Toasty Gear and from people who chose to share theirs.
// Sharing is always a choice. Someone fills in a small form, Toasty Gear looks at the app, and only then it shows here.
// The server is library/worker.js (address in data-library). Without an address the page shows the apps by Toasty Gear
// and leaves every button for sharing out.
//
// What goes to the server: the name, the description, a made-up username, the kind and the code. Never the chat, never what someone connected.
// Who may take an app back? This browser keeps a random key for each app it sent; the server only has the hash of it.
import { makeName, isName } from '../library/names.js';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined && k !== '')); return e; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('studio-' + k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem('studio-' + k, JSON.stringify(v)); return true; } catch { return false; } };

export const KINDS = [['work', 'Work'], ['live', 'Live data'], ['focus', 'Time and focus'], ['home', 'Everyday'], ['game', 'Fun']];
// Our own apps in the order of the library. The picture of each is in examples/shots (made with tools/shots.js).
const OURS = {
  'command-center': 'work', 'planet-guard': 'game', departures: 'live', 'focus-plant': 'focus', 'record-player': 'home', markets: 'live', 'launch-checklist': 'work', melty: 'game', weather: 'live',
  'meeting-meter': 'work', 'glow-clock': 'focus', newsroom: 'live', 'egg-timer': 'home', 'zoom-buttons': 'work', 'insta-desk': 'live', 'water-glass': 'home', 'next-meeting': 'work', 'stock-ticker': 'live'
};
const PAGE = matchMedia('(max-width:900px)').matches ? 8 : 9;   // whole rows
const TROUBLE = {
  personal: (d) => `The code of your app has ${d.what || 'something personal'} in it, and everyone can read the code. Ask for a change first: “Take ${d.what || 'it'} out of the app.”`,
  known: () => 'This app is already in the library. Change it to make it yours, then publish that one.',
  words: () => 'Please leave links and email addresses out of the name and the description.',
  limit: () => 'You’ve sent a lot of apps today. Please try again tomorrow.',
  big: () => 'This app is too big for the library.'
};
const STATE = { waiting: 'We’re looking at it', live: 'In the library', no: 'Not added', gone: 'Removed' };

// base: where the repository is. makePlayer(canvas): a virtual Playdeck. onOpen(app, upload): show it in the Studio, at the upload step if upload is true. note(chat, text): a line in its chat. busy(): the Studio is working.
export function library({ root, base, api, makePlayer, onOpen, note, current, busy }) {
  api = (api || '').replace(/\/$/, '');
  const $ = (id) => root.querySelector('#st-lib-' + id), section = root.querySelector('#st-library'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ours = [], shared = [], more = '', kind = '', room = PAGE, sent = read('shared', []);
  const call = async (path, data) => {
    const r = await fetch(api + path, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}), d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'failed'), { code: d.error, data: d }); return d;
  };

  // ---- the cards ----
  // A card plays its app while the mouse is on it. One at a time, and never on touch screens.
  let player = null, timer = 0;
  function quiet() { clearTimeout(timer); if (player) { player.stop(); player.canvas.remove(); player = null; } }
  function plays(card, app) {
    if (still) return;
    const start = () => { quiet(); timer = setTimeout(async () => {
      const code = await codeOf(app).catch(() => ''); if (!code || !card.matches(':hover,:focus-visible')) return;
      const c = el('canvas', { width: 320, height: 240 }); c.setAttribute('aria-hidden', 'true'); player = makePlayer(c, (e) => { if (e.type === 'error') quiet(); else if (e.type === 'ready') setTimeout(() => { if (player?.canvas === c) card.querySelector('.pic').append(c); }, 120); }); player?.load(code, '', false, '', false);
    }, 180); };
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') start(); }); card.addEventListener('focus', () => { if (card.matches(':focus-visible')) start(); });
    card.addEventListener('pointerleave', quiet); card.addEventListener('blur', quiet);
  }
  const codeOf = async (app) => (app.code ??= (await call('/apps/' + app.id.slice(4))).code);
  function card(app) {
    const img = el('img', { src: app.shot, alt: '', width: 320, height: 240, loading: 'lazy', decoding: 'async' }), b = el('button', { type: 'button', className: 'open' },
      el('span', { className: 'pic' }, img), el('b', { textContent: app.name }), el('span', { className: 'what', textContent: app.about }), el('small', { textContent: 'By ' + app.by + (app.keys ? ' · Presses keys on your computer' : '') }));
    plays(b, app);
    const go = async (upload) => {
      if (busy()) return say('Your app is still being made. Wait for it to finish, then open this one.');
      say(''); try { await codeOf(app); } catch { return say('This app didn’t open. Please try again.'); }
      quiet(); onOpen(app, upload);
    };
    b.onclick = () => go(false);
    // Upload opens the app in the Studio too: that is where someone picks their Playdeck, allows keys, or fills in what the app needs.
    const up = el('button', { type: 'button', className: 'btn up-go', textContent: 'Upload' }), tryIt = el('button', { type: 'button', className: 'btn line', textContent: 'Try it' });
    up.setAttribute('aria-label', 'Upload ' + app.name + ' to your Playdeck'); tryIt.setAttribute('aria-label', 'Try ' + app.name); up.onclick = () => go(true); tryIt.onclick = () => go(false);
    return el('li', { className: 'card' }, b, el('div', { className: 'do' }, up, tryIt));
  }
  const say = (t) => { const p = $('say'); p.textContent = t; p.hidden = !t; };
  const all = () => { const list = [...shared, ...ours]; return kind ? list.filter((a) => a.kind === kind) : list; };
  function draw() {
    quiet(); const list = all(), have = new Set([...shared, ...ours].map((a) => a.kind));
    $('kinds').replaceChildren(...[['', 'All'], ...KINDS.filter(([k]) => have.has(k))].map(([k, t]) => { const b = el('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', kind === k); b.onclick = () => { kind = k; room = PAGE; draw(); [...$('kinds').children].find((x) => x.textContent === t)?.focus({ preventScroll: true }); }; return b; }));
    $('list').replaceChildren(...list.slice(0, room).map(card)); $('more').hidden = list.length <= room && !more;
  }
  $('more').onclick = async () => {
    const n = room; room += PAGE; if (more && all().length < room) await fetchMore().catch(() => {});
    draw(); $('list').children[n]?.querySelector('.open').focus({ preventScroll: true });
  };
  async function fetchMore() {
    const d = await call('/apps' + (more ? '?before=' + more : '')); more = d.more || '';
    shared.push(...d.apps.filter((a) => !shared.some((s) => s.id === 'lib-' + a.id)).map((a) => ({ ...a, id: 'lib-' + a.id, shared: true, shot: `${api}/apps/${a.id}/shot` })));
  }

  // ---- sharing ----
  const keep = () => write('shared', sent);
  // The last time this chat was sent, and whether the version in use is that one.
  const last = (c) => sent.find((s) => s.chat === c.id && !['no', 'gone'].includes(s.state));
  const box = $('form'), form = box.querySelector('form'), f = form.elements, bad = box.querySelector('.bad');
  // People get a username. They can ask for another one, but not type one, so no real names end up in public.
  let user = ''; const who = (n) => { user = n; $('by').textContent = n; };
  $('by-new').onclick = () => who(makeName());
  // A first guess. Toasty Gear can change it when approving.
  const guess = (c) => { const t = `${c.name} ${c.about}`; return /\bnet\s*\.\s*(get|send)\b/.test(c.code) ? 'live' : /\b(game|play(er)? against|score|dodge|pet|dance)\b/i.test(t) ? 'game' : /\b(timer|clock|focus|countdown|pomodoro|minutes)\b/i.test(t) ? 'focus' : /\b(work|meeting|task)/i.test(t) || /\bkeys\s*\.\s*send\b/.test(c.code) ? 'work' : 'home'; };
  const fail = (t) => { bad.textContent = t; bad.hidden = !t; };
  let app = null;
  // The last card in the chat, under the upload: the app is done, so this is the moment to ask.
  const button = el('button', { type: 'button', id: 'st-publish', className: 'btn line' }), head = el('h3'), text = el('p'), shareCard = el('section', { className: 'up share-it', id: 'st-share' }, head, text, el('div', { className: 'acts' }, button));
  button.onclick = () => ask(current());
  function refresh() {
    const c = current(); shareCard.hidden = !api || !c; if (shareCard.hidden) return;
    const s = last(c), same = !!s && s.v === c.v, live = s?.state === 'live';
    head.textContent = !same ? 'Share it with everyone' : live ? 'It’s in the library' : 'Waiting for approval';
    text.textContent = !s ? 'Put your app in the library, so others can use it too. Your chat stays private.' : !same ? 'You made a new version. Publish it to replace the one you shared.' : live ? 'Everyone can try it now. You can remove it under “Your shared apps”, below the library.' : 'We look at every app first. You’ll see it in the library once it’s approved.';
    button.hidden = same; button.textContent = s ? 'Publish the new version' : 'Publish your app';
  }
  function ask(c) {
    if (!c) return; app = c; fail(''); const s = last(c);
    if (ours.some((o) => o.code === c.code)) return note(c, 'This one is already in the library. Ask for a change to make it yours, then publish it.');
    f.name.value = s?.name || c.name.slice(0, 24); f.about.value = s?.about || c.about.slice(0, 200); who(isName(read('username', '')) ? read('username', '') : makeName()); f.ok.checked = false;
    box.showModal(); f.name.focus();
  }
  box.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => box.close(); });
  form.onsubmit = async (e) => {
    e.preventDefault(); const go = form.querySelector('.btn:not(.line)'), c = app, old = last(c); if (go.disabled) return; fail('');
    const d = { name: f.name.value.trim(), about: f.about.value.trim(), by: user, kind: guess(c), code: c.code, key: crypto.randomUUID(), ...(old ? { replaces: { id: old.id, key: old.key } } : {}) };
    go.disabled = true;
    try {
      const r = await call('/apps', d); sent = [{ id: r.id, key: d.key, chat: c.id, v: c.v, name: d.name, about: d.about, kind: d.kind, state: 'waiting', old: old ? { id: old.id, key: old.key } : undefined }, ...sent.filter((s) => s !== old)]; write('username', user);
      if (!keep()) note(c, 'This browser is full, so you can’t remove your app from the library yourself later. Write to us and we’ll do it.');
      box.close(); note(c, 'Thanks for sharing. We look at every app first. Once it’s approved, it shows in the library under this page.'); mine(); refresh();
    } catch (x) { fail((TROUBLE[x.code] || (() => 'That didn’t work. Please try again.'))(x.data || {})); } finally { go.disabled = false; }
  };
  // What this person shared, with a way to take it back.
  function mine() {
    const list = sent.filter((s) => s.state !== 'gone'); $('mine').hidden = !list.length;
    $('mine-list').replaceChildren(...list.map((s) => {
      const b = el('button', { type: 'button', textContent: s.state === 'no' ? 'Clear' : 'Remove' }); b.setAttribute('aria-label', b.textContent + ' ' + s.name);
      b.onclick = async () => {
        if (s.state !== 'no') {
          if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Remove it?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Remove'; }, 3000); return; }
          b.disabled = true; try { for (const x of [s, s.old]) if (x) await call('/remove', { id: x.id, key: x.key }); } catch { b.disabled = false; return say('That didn’t work. Please try again.'); }
        }
        sent = sent.filter((x) => x !== s); shared = shared.filter((a) => !['lib-' + s.id, 'lib-' + s.old?.id].includes(a.id)); keep(); mine(); draw(); refresh();
      };
      return el('li', {}, el('b', { textContent: s.name }), el('span', { textContent: STATE[s.state] || STATE.waiting }), b);
    }));
  }
  async function states() {
    if (!sent.length) return; const d = await call('/status', { apps: sent.slice(0, 50).map(({ id, key }) => ({ id, key })) });
    for (const s of sent) if (d.states[s.id]) { s.state = d.states[s.id]; if (s.state !== 'waiting') delete s.old; } keep(); mine(); refresh();
  }
  const report = (a) => call('/report', { id: a.id.slice(4) });

  $('invite').hidden = !api;
  return {
    card: shareCard, refresh, report, ask, on: !!api,
    start(starters) {
      ours = Object.entries(OURS).map(([id, k]) => { const s = starters.find((x) => x.id === id); return s && { ...s, kind: k, by: 'Toasty Gear', keys: /\bkeys\s*\.\s*(send|media)\b/.test(s.code), shot: new URL(`examples/shots/${id}.png`, base).href, from: s }; }).filter(Boolean);
      section.hidden = false; draw(); mine(); if (api) { fetchMore().then(draw).catch(() => { /* our own apps are there */ }); states().catch(() => { /* next visit */ }); }
    }
  };
}
