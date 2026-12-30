// "Connect your app": the steps between a new app and live data. An app says what it needs in app({ setup: [...] }); this file
// shows those steps, keeps the answers in this browser, and passes requests of the preview on to the Live server.
// A key or a secret link goes to the Live server once and comes back sealed; only the sealed text is kept, here and on the Playdeck.
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('studio-' + k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem('studio-' + k, JSON.stringify(v)); } catch { /* private window */ } };
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const WHY = {
  setup: 'Finish the steps to see your own data.', key: 'That key or sign-in isn’t accepted. Check it and connect again.', offline: 'You seem to be offline.', busy: 'That website is busy. The app tries again by itself.',
  notfound: 'The website doesn’t know what this app asks for.', empty: 'The website answered, but not with what this app expects.', failed: 'The website didn’t give a usable answer.'
};
export const usesNet = (code) => /\bnet\s*\.\s*(get|send)\b/.test(code);
export const websites = (code) => [...new Set([...code.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)].map((m) => m[1].toLowerCase()))];

export function connect({ live, spot, reload, repair }) {
  live = (live || '').replace(/\/$/, '');
  const post = async (path, body) => { const r = await fetch(live + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'failed'), { code: d.error }); return d; };
  const box = el('section', { className: 'connect', hidden: true }), title = el('h3'), note = el('p', { className: 'connect-note' }), list = el('ol'), fix = el('button', { type: 'button', className: 'btn line', hidden: true, textContent: 'Repair it' });
  note.setAttribute('role', 'status'); box.append(title, note, list, fix); spot.after(box);
  let app = null, setup = [], open = null, trouble = null, working = false, services = null;
  const known = load('known', {}), filled = () => (app.filled ??= app.own ? {} : load('filled-' + app.id, {}));
  const same = (s) => s.type === 'key' ? 'key:' + s.host : s.type === 'account' ? 'account:' + s.service : s.type === 'place' ? 'place' : '';
  const secret = (s) => ['key', 'link', 'account'].includes(s.type);
  // The key, link or sign-in that a website just refused.
  const refused = (s) => trouble?.error === 'key' && secret(s) && filled()[s.id] !== undefined && (s.type !== 'key' || !s.host || trouble.request.includes(s.host));
  const missing = () => setup.filter((s) => filled()[s.id] === undefined);
  const save = () => { if (!app.own) keep('filled-' + app.id, app.filled); reload(app, true); };
  const values = () => { const v = {}; for (const s of setup) if (filled()[s.id] !== undefined) v[s.id] = filled()[s.id]; return v; };

  function set(s, v) {
    if (v === undefined) delete filled()[s.id]; else { filled()[s.id] = v; if (same(s)) { known[same(s)] = v; keep('known', known); } }
    open = v === undefined ? s.id : null; trouble = null; save(); draw();
  }
  function status() {
    const left = missing().length;
    title.textContent = left ? 'Connect your app' : setup.some(refused) ? 'Check your connection' : setup.length ? 'Your app is connected' : 'Live data';
    note.classList.toggle('bad', !!trouble && !left); fix.hidden = !(trouble && !left && ['notfound', 'empty', 'failed'].includes(trouble.error));
    note.textContent = !live ? 'You see example data. Live data isn’t available yet.' : left ? 'You see example data until this is done.' : trouble ? WHY[trouble.error] || WHY.failed : working ? 'What you see is live.' : 'Getting live data…';
  }
  const failed = (row, text) => { let p = row.querySelector('.bad'); if (!p) { p = el('p', { className: 'bad' }); p.setAttribute('role', 'alert'); row.append(p); } p.textContent = text; };

  function field(s, row) {
    const id = 'st-c-' + s.id, input = el('input', { id, autocomplete: 'off', spellcheck: false, maxLength: 2000 }), go = el('button', { className: 'btn', textContent: s.type === 'place' ? 'Search' : 'Save' }), form = el('form', {}, input, go), now = filled()[s.id];
    input.setAttribute('aria-label', s.label);
    if (s.type === 'account') {
      const b = el('button', { type: 'button', className: 'btn', textContent: 'Sign in' }); b.onclick = () => signin(s, row, b); return [b];
    }
    if (s.type === 'choice') {
      const sel = el('select', { id }, ...s.options.map((o) => el('option', { value: String(o), textContent: String(o), selected: o === (now ?? s.start) }))); sel.setAttribute('aria-label', s.label);
      form.replaceChildren(sel, go); form.onsubmit = (e) => { e.preventDefault(); set(s, s.options[sel.selectedIndex]); }; return [form];
    }
    if (secret(s)) {
      input.type = 'password'; input.placeholder = s.type === 'link' ? 'Paste the link' : 'Paste the key'; go.textContent = 'Connect';
      form.onsubmit = async (e) => {
        e.preventDefault(); const v = input.value.trim(); if (!v) return; go.disabled = true;
        try { const d = await post('/seal', { type: s.type, value: v, host: s.host }); input.value = ''; set(s, { $: d.sealed }); }
        catch (x) { failed(row, x.code === 'link' ? 'That isn’t a link. It should start with https://' : 'That didn’t work. Please try again.'); go.disabled = false; }
      };
      const steps = (s.steps || []).map((t, i) => { const li = el('li', { textContent: t }); if (!i && s.url) li.append(' ', el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open ' + new URL(s.url).hostname.replace(/^www\./, '') })); return li; });
      return [el('ul', { className: 'how' }, ...steps), form, el('p', { className: 'fine', textContent: 'We encrypt it right away and don’t keep a copy. ' + (s.type === 'link' ? 'Only your own apps use it.' : 'It is only ever sent to ' + s.host + '.') })];
    }
    if (s.type === 'place') {
      const found = el('div', { className: 'chips' }); input.placeholder = 'Amsterdam'; input.value = now?.name || '';
      form.onsubmit = async (e) => {
        e.preventDefault(); if (input.value.trim().length < 2) return; go.disabled = true;
        try {
          const d = await (await fetch(live + '/place?q=' + encodeURIComponent(input.value.trim()))).json(); if (!d.places) throw new Error();
          found.replaceChildren(...d.places.map((p) => { const b = el('button', { type: 'button', textContent: p.full }); b.onclick = () => set(s, { name: p.name, lat: p.lat, lon: p.lon }); return b; }));
          if (!d.places.length) failed(row, 'We can’t find that place. Try the nearest town.'); else row.querySelector('.bad')?.remove();
        } catch { failed(row, 'Searching didn’t work. Please try again.'); }
        go.disabled = false;
      };
      return [form, found, el('p', { className: 'fine' }, 'Places by ', el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener', textContent: 'OpenStreetMap' }))];
    }
    input.type = s.type === 'number' ? 'number' : 'text'; if (s.type === 'number') input.step = 'any'; input.value = now ?? s.start ?? ''; input.maxLength = 120;
    form.onsubmit = (e) => { e.preventDefault(); const v = input.value.trim(); if (v) set(s, s.type === 'number' ? Number(v) : v); }; return [form];
  }
  async function signin(s, row, b) {
    const nonce = crypto.randomUUID(), w = window.open(`${live}/connect?service=${encodeURIComponent(s.service)}&origin=${encodeURIComponent(location.origin)}&nonce=${nonce}`, 'studio-connect', 'width=520,height=720');
    if (!w) return failed(row, 'Your browser blocked the sign-in window. Allow it and try again.');
    b.disabled = true;
    const hear = (e) => { if (e.origin !== new URL(live).origin || e.data?.live !== nonce) return; end(); if (e.data.sealed) set(s, { $: e.data.sealed }); else failed(row, 'You’re not connected. Please try again.'); };
    const end = () => { removeEventListener('message', hear); clearInterval(gone); b.disabled = false; }, gone = setInterval(() => { if (w.closed) setTimeout(end, 1500); }, 1000);
    addEventListener('message', hear);
  }
  function draw() {
    box.hidden = !app || (!setup.length && !usesNet(app.code)); if (box.hidden) return; status();
    const next = open ?? missing()[0]?.id ?? setup.find(refused)?.id;
    list.replaceChildren(...setup.map((s) => {
      const v = filled()[s.id], row = el('li', { className: v === undefined ? '' : refused(s) ? 'wrong' : 'done' }), b = el('button', { type: 'button', className: 'more', textContent: v === undefined ? 'Set up' : 'Change' }), show = v === undefined ? '' : refused(s) ? 'Not accepted' : secret(s) ? 'Connected' : String(v?.name ?? v);
      b.setAttribute('aria-label', b.textContent + ': ' + s.label); b.onclick = () => { open = open === s.id ? null : s.id; draw(); list.querySelector('input,select,.btn')?.focus(); };
      row.append(el('div', { className: 'row' }, el('b', { textContent: s.label }), el('span', { textContent: show }), next === s.id ? null : b));
      if (next === s.id && live) {
        row.append(...field(s, row));
        if (v !== undefined && secret(s)) { const off = el('button', { type: 'button', className: 'more', textContent: 'Disconnect' }); off.onclick = async () => { if (s.type === 'account') await post('/forget', { sealed: v.$ }).catch(() => {}); delete known[same(s)]; keep('known', known); set(s, undefined); }; row.append(off); }
        if (s.type === 'account' && services && !services.some((x) => x.id === s.service)) failed(row, 'Signing in here isn’t possible yet.');
      }
      return row;
    }));
  }
  fix.onclick = () => repair(trouble);

  return {
    values, missing: () => (app ? missing() : []), live: () => !!live, setup: () => setup, show: () => { box.scrollIntoView({ block: 'center' }); list.querySelector('input,select,.btn')?.focus(); },
    // Before an app loads: what it gets to know.
    before: (a) => { if (a !== app) { app = a; setup = a.setup || []; open = null; } trouble = null; working = false; return live ? JSON.stringify(values()) : ''; },
    // The app has loaded and says what it needs. Something connected for another app is used again.
    ready(needs) {
      const first = !app.setup; setup = app.setup = needs || []; let used = false;
      for (const s of setup) if (filled()[s.id] === undefined && known[same(s)] !== undefined) { filled()[s.id] = known[same(s)]; used = true; }
      if (setup.some((s) => s.type === 'account') && live && !services) fetch(live + '/services').then((r) => r.json()).then((d) => { services = d.services; draw(); }).catch(() => {});
      draw(); if (used || (first && setup.some((s) => filled()[s.id] !== undefined))) save();
    },
    async ask(id, request, answer) {
      const at = app; let d; try { d = await post('/get', { ...JSON.parse(request), zone }); } catch (e) { d = { error: navigator.onLine === false ? 'offline' : 'failed' }; }
      if (at !== app) return; answer(id, d.error ? { error: d.error } : { data: d.data });
      const was = trouble?.error === 'key'; if (d.error) trouble = { error: d.error, detail: d.detail || '', request: JSON.parse(request).u }; else { working = true; trouble = null; }
      if (was !== (trouble?.error === 'key')) draw(); else status();
    },
    // Tries the requests of a new app that need no account yet. Returns what is wrong, for Claude to repair, or ''.
    async probe(requests) {
      if (!live) return '';
      const wrong = await Promise.all(requests.slice(0, 4).map(async (r) => { const q = JSON.parse(r); if (q.m !== 'GET') return ''; try { const d = await post('/get', { ...q, zone }); return d.error && d.detail && d.error !== 'offline' ? `net.get ${q.u} gives the error "${d.error}": ${d.detail}${['busy', 'key'].includes(d.error) ? ' This website refuses our shared server. Use another source.' : ''}` : ''; } catch { return ''; } }));
      return wrong.filter(Boolean).join('\n').slice(0, 2500);
    },
    async pass() { const p = load('pass', null); if (p?.zone === zone && p.live === live) return p.deck; const d = await post('/deck', { zone }); keep('pass', { deck: d.deck, zone, live }); return d.deck; },
    address: live
  };
}
