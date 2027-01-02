// "Connect your app": the steps between a new app and live data. An app says what it needs in app({ setup: [...] }); this file
// shows those steps, keeps the answers in this browser, and passes requests of the preview on to the Live server.
// A key or a secret link goes to the Live server once and comes back sealed; only the sealed text is kept, here and on the Playdeck.
// "Connected" is only ever said after the website really answered: a link is tried before it is kept, a key by the app itself.
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('studio-' + k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem('studio-' + k, JSON.stringify(v)); } catch { /* private window */ } };
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const WHY = {
  setup: 'Finish the steps to see your own data.', key: 'A website doesn’t let this app in.', offline: 'You seem to be offline.', busy: 'That website is busy. The app tries again by itself.',
  notfound: 'The website doesn’t know what this app asks for.', empty: 'The website answered, but not with what this app expects.', failed: 'The website didn’t give a usable answer.'
};
// What to copy from Google Calendar, in the words of the person's own screen.
const GOOGLE = {
  en: ['Settings for my calendars', 'Integrate calendar', 'Secret address in iCal format'], nl: ['Instellingen voor mijn agenda’s', 'Agenda integreren', 'Geheim adres in iCal-indeling'],
  de: ['Einstellungen für meine Kalender', 'Kalender integrieren', 'Privatadresse im iCal-Format'], fr: ['Paramètres de mes agendas', 'Intégrer l’agenda', 'Adresse secrète au format iCal'],
  es: ['Configuración de mis calendarios', 'Integrar el calendario', 'Dirección secreta en formato iCal']
};
const words = GOOGLE[(navigator.language || 'en').slice(0, 2).toLowerCase()] || GOOGLE.en;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const usesNet = (code) => /\bnet\s*\.\s*(get|send)\b/.test(code);
export const websites = (code) => [...new Set([...code.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)].map((m) => m[1].toLowerCase()))];

export function connect({ live, reload, repair, changed }) {
  live = (live || '').replace(/\/$/, '');
  const post = async (path, body) => { const r = await fetch(live + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'failed'), { code: d.error }); return d; };
  const box = el('section', { className: 'connect', hidden: true }), title = el('h3'), note = el('p', { className: 'connect-note' }), list = el('ol'), again = el('button', { type: 'button', className: 'btn line', hidden: true, textContent: 'Try again' }), fix = el('button', { type: 'button', className: 'btn line', hidden: true, textContent: 'Repair the app' });
  let quiet = false, calm; // no request a few seconds after the start: this app only asks after a press
  note.setAttribute('role', 'status'); box.append(title, note, list, el('div', { className: 'again' }, again, fix)); 
  let app = null, setup = [], open = null, working = false, asked = false, services = null, troubles = new Map(), tried = {};
  const known = load('known', {}), filled = () => (app.filled ??= app.own ? {} : load('filled-' + app.id, {}));
  // How the app reads a link: as a calendar, as a feed, or something of its own.
  const reads = (s) => (app.code.match(new RegExp('net\\s*\\.\\s*get\\(\\s*[\'"]\\{' + s.id + '\\}[\'"]\\s*,\\s*\\{(?:(?!net\\s*\\.)[^]){0,400}?\\bas\\s*:\\s*[\'"](calendar|feed)[\'"]')) || [])[1];
  const google = (s) => s.type === 'link' && reads(s) === 'calendar' && (/(^|\.)google\.com$/.test(hostOf(s.url)) || /google/i.test(s.label));
  const same = (s) => s.type === 'key' ? 'key:' + s.host : s.type === 'account' ? 'account:' + s.service : s.type === 'place' ? (setup.filter((x) => x.type === 'place').length === 1 ? 'place' : '') : google(s) && setup.filter(google).length === 1 ? 'link:google-calendar' : '';
  // The place an app starts with, when it asks for several: setup.get('first', { name: 'Tokyo', lat: 35.68, lon: 139.69 }).
  const startsIn = (s) => {
    const p = s.start && typeof s.start === 'object' ? s.start : (app.code.match(new RegExp('setup\\s*\\.\\s*get\\(\\s*[\'"]' + s.id + '[\'"]\\s*,\\s*\\{\\s*name\\s*:\\s*([\'"])(?<name>.{1,60}?)\\1\\s*,\\s*lat\\s*:\\s*(?<lat>-?[\\d.]+)\\s*,\\s*lon\\s*:\\s*(?<lon>-?[\\d.]+)')) || {}).groups;
    return p && p.name && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) ? { name: String(p.name).slice(0, 60), lat: +p.lat, lon: +p.lon } : undefined;
  };
  // The accounts someone can sign in to instead of pasting a calendar link.
  const signins = (s) => s.type !== 'link' || reads(s) !== 'calendar' ? [] : (services || []).filter((x) => google(s) ? x.id === 'google-calendar' : /outlook|office|live\.com/.test(hostOf(s.url)) ? x.id === 'outlook' : ['google-calendar', 'outlook'].includes(x.id));
  const secret = (s) => ['key', 'link', 'account'].includes(s.type);
  // The key, link or sign-in that a website just refused.
  const refused = (s) => secret(s) && filled()[s.id] !== undefined && tried[s.id]?.ok === false;
  const missing = () => setup.filter((s) => filled()[s.id] === undefined);
  const save = () => { if (!app.own) keep('filled-' + app.id, app.filled); reload(app, true); };
  const values = () => { const v = {}; for (const s of setup) if (filled()[s.id] !== undefined) v[s.id] = filled()[s.id]; return v; };

  function set(s, v) {
    if (v === undefined) delete filled()[s.id]; else { filled()[s.id] = v; if (same(s)) { known[same(s)] = v; keep('known', known); } }
    if (v === undefined || s.type !== 'link') delete tried[s.id];
    open = v === undefined ? s.id : null; save(); draw();
  }
  // Tries a link before it is kept. Returns { ok, next } or { ok: false, why, error }.
  async function tryLink(s, sealed) {
    const as = reads(s); if (!as) return { ok: null };
    const d = await post('/get', { m: 'GET', u: `{${s.id}}`, as, keys: { [s.id]: sealed }, zone });
    if (d.error) return { ok: false, error: d.error, why: d.why };
    const e = d.data?.[0]; return { ok: true, next: !e ? (as === 'calendar' ? 'Nothing planned in the next two weeks.' : '') : as === 'calendar' ? `Next: ${e.title}, ${e.day}${e.allDay ? '' : ' ' + e.clock}` : 'Latest: ' + e.title };
  }
  function wrong(s, t) {
    if (s.type === 'account') return 'You’re no longer signed in. Sign in again.';
    if (s.type === 'key') return `${s.host || 'The website'} doesn’t accept this key. Copy it again, without spaces.`;
    if (google(s)) return { public: `This is the public address, and Google keeps it closed because your calendar is private. Copy the one below it: “${words[2]}”.`, page: `This is a page, not your calendar. Copy the “${words[2]}”.`, gone: `Google doesn’t know this link. Copy the “${words[2]}” again.` }[t?.why] || `This link doesn’t work. Copy the “${words[2]}”.`;
    return t?.why === 'page' ? 'This is a web page, not the link the app needs. Follow the steps and copy that one.' : 'This link doesn’t work. Copy it again.';
  }
  function status() {
    const left = missing().length, bad = setup.find(refused), trouble = [...troubles.values()].find((t) => t.error !== 'key' && t.error !== 'setup') || [...troubles.values()].find((t) => t.error === 'key'), stuck = !left && !bad && trouble;
    title.textContent = left ? 'Connect your app' : bad ? 'Almost there' : stuck ? 'Your app has no data' : working ? (setup.length ? 'Your app is connected' : 'Live data') : asked || !quiet && usesNet(app.code) ? 'Connecting…' : 'Your app is ready';
    note.classList.toggle('bad', !!stuck || !!bad && !left);
    fix.hidden = !(stuck && ['notfound', 'empty', 'failed', 'key'].includes(trouble.error)); again.hidden = !stuck;
    note.textContent = !live ? 'You see example data. Live data isn’t available yet.' : left ? `You see example data. ${left === 1 ? 'One step' : left + ' steps'} to go.` : bad ? `“${bad.label}” doesn’t work yet.` : stuck ? WHY[trouble.error] || WHY.failed : working ? 'What you see is live. You can put it on your Playdeck now.' : !usesNet(app.code) ? 'It uses what you filled in.' : quiet && !asked ? 'It gets live data when you use it.' : 'Getting your live data.';
  }
  const failed = (row, text) => { let p = row.querySelector('.bad'); if (!p) { p = el('p', { className: 'bad' }); p.setAttribute('role', 'alert'); const f = row.querySelector('form'); if (f) f.after(p); else row.append(p); } p.textContent = text; };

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
      const link = s.type === 'link', check = el('p', { className: 'fine', hidden: true, textContent: 'Trying your link…' }); check.setAttribute('role', 'status');
      input.type = link ? 'text' : 'password'; if (link) input.inputMode = 'url'; input.placeholder = link ? 'Paste the link' : 'Paste the key'; go.textContent = 'Connect';
      form.onsubmit = async (e) => {
        e.preventDefault(); const v = input.value.trim().replace(/^webcal:/i, 'https:'), at = app; if (!v || go.disabled) return;
        row.querySelector('.bad')?.remove(); go.disabled = true; check.hidden = !link;
        try {
          // The settings page itself, or the page of a public calendar: Google sends that on to a sign-in, so don't even ask.
          const page = google(s) && hostOf(v) === 'calendar.google.com' && !/\/ical\//.test(v), d = page ? null : await post('/seal', { type: s.type, value: v, host: s.host }), t = page ? { ok: false, error: 'key', why: 'page' } : link ? await tryLink(s, d.sealed) : { ok: null };
          if (at !== app) return;
          if (t.ok === false) { failed(row, t.error === 'key' ? wrong(s, t) : t.error === 'busy' ? 'That website is busy. Try again in a minute.' : 'We couldn’t reach that link. Try again in a minute.'); input.select(); }
          else { input.value = ''; tried[s.id] = t; return set(s, { $: d.sealed }); }
        } catch (x) { if (at === app) failed(row, x.code === 'link' ? 'That isn’t a link. It should start with https://' : navigator.onLine === false ? 'You seem to be offline.' : 'That didn’t work. Please try again.'); }
        go.disabled = false; check.hidden = true;
      };
      if (link) input.onpaste = () => setTimeout(() => { if (/^(https|webcal):\/\/\S+$/i.test(input.value.trim())) form.requestSubmit(); });
      const out = (href, text) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: text });
      const steps = google(s) ? [
        el('li', {}, out('https://calendar.google.com/calendar/u/0/r/settings', 'Open Google Calendar settings'), ` on a computer. On the left, under “${words[0]}”, click your calendar.`),
        el('li', {}, `Scroll down to “${words[1]}” and copy the last address there:`,
          el('div', { className: 'which' }, el('p', { className: 'no' }, el('b', { textContent: 'Not this one' }), el('code', { textContent: '…/public/basic.ics' })), el('p', { className: 'yes' }, el('b', { textContent: words[2] }), el('code', { textContent: '…/private-…/basic.ics' })))),
        el('li', { textContent: 'Paste it here.' })
      ] : (s.steps || []).map((t, i) => { const li = el('li', { textContent: t }); if (!i && s.url) li.append(' ', out(s.url, 'Open ' + hostOf(s.url))); return li; });
      const paste = [el('ul', { className: 'how' }, ...steps), form, check, el('p', { className: 'fine', textContent: (google(s) ? 'Is that address missing? Then your work or school has switched it off. ' : '') + 'We encrypt it right away and don’t keep a copy. ' + (link ? 'Only your own apps use it.' : 'It is only ever sent to ' + s.host + '.') })];
      const doors = signins(s).map((x) => { const b = el('button', { type: 'button', className: 'btn', textContent: 'Sign in with ' + x.name.replace(/ Calendar$/, '') }); b.onclick = () => signin(s, row, b, x.id); return b; });
      return doors.length ? [el('div', { className: 'doors' }, ...doors), el('details', {}, el('summary', { textContent: 'Or paste a link' }), ...paste)] : paste;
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
  async function signin(s, row, b, service = s.service) {
    const nonce = crypto.randomUUID(), w = window.open(`${live}/connect?service=${encodeURIComponent(service)}&origin=${encodeURIComponent(location.origin)}&nonce=${nonce}`, 'studio-connect', 'width=520,height=720');
    if (!w) return failed(row, 'Your browser blocked the sign-in window. Allow it and try again.');
    b.disabled = true;
    const hear = (e) => { if (e.origin !== new URL(live).origin || e.data?.live !== nonce) return; end(); if (e.data.sealed) { delete tried[s.id]; set(s, { $: e.data.sealed }); } else failed(row, 'You’re not connected. Please try again.'); };
    const end = () => { removeEventListener('message', hear); clearInterval(gone); b.disabled = false; }, gone = setInterval(() => { if (w.closed) setTimeout(end, 1500); }, 1000);
    addEventListener('message', hear);
  }
  function draw() {
    changed();
    box.hidden = !app || (!setup.length && !usesNet(app.code)); if (box.hidden) return; status();
    const next = open ?? missing()[0]?.id ?? setup.find(refused)?.id;
    list.replaceChildren(...setup.map((s) => {
      const v = filled()[s.id], row = el('li', { className: v === undefined ? '' : refused(s) ? 'wrong' : secret(s) && !tried[s.id]?.ok ? 'wait' : 'done' }), b = el('button', { type: 'button', className: 'more', textContent: v === undefined ? 'Set up' : 'Change' }), t = tried[s.id], show = v === undefined ? '' : refused(s) ? 'Doesn’t work yet' : secret(s) ? (t?.ok ? 'Connected' : asked || !quiet ? 'Checking…' : 'Saved') : String(v?.name ?? v);
      b.setAttribute('aria-label', b.textContent + ': ' + s.label); b.onclick = () => { open = open === s.id ? null : s.id; draw(); list.querySelector('input,select,.btn')?.focus(); };
      row.append(el('div', { className: 'row' }, el('b', { textContent: s.label }), el('span', { textContent: show }), next === s.id ? null : b));
      if (t?.ok && t.next && next !== s.id) row.append(el('p', { className: 'fine', textContent: t.next }));
      if (next === s.id && refused(s)) failed(row, wrong(s, t));
      if (next === s.id && live) {
        row.append(...field(s, row));
        if (v !== undefined && secret(s)) { const off = el('button', { type: 'button', className: 'more', textContent: 'Disconnect' }); off.onclick = async () => { if (s.type === 'account' || signins(s).length) await post('/forget', { sealed: v.$ }).catch(() => {}); delete known[same(s)]; keep('known', known); set(s, undefined); }; row.append(off); }
        if (s.type === 'account' && services && !services.some((x) => x.id === s.service)) failed(row, 'Signing in here isn’t possible yet.');
      }
      return row;
    }));
  }
  fix.onclick = () => { const t = [...troubles.values()].find((x) => x.error !== 'setup'); if (t) repair(t); };
  again.onclick = () => reload(app, true);

  return {
    values, missing: () => (app ? missing() : []), wrong: () => !!app && setup.some(refused), asks: () => asked, live: () => !!live, setup: () => setup, show: () => { box.scrollIntoView({ block: 'center' }); list.querySelector('input,select,.btn')?.focus(); },
    // Before an app loads: what it gets to know.
    before: (a) => { if (a !== app) { app = a; setup = a.setup || []; open = null; tried = {}; } troubles = new Map(); working = asked = quiet = false; clearTimeout(calm); calm = setTimeout(() => { quiet = true; if (app && !asked) draw(); }, 5000); return live ? JSON.stringify(values()) : ''; },
    // The app has loaded and says what it needs. Something connected for another app is used again.
    ready(needs) {
      const first = !app.setup; setup = app.setup = needs || []; let used = false;
      const towns = setup.filter((s) => s.type === 'place'), starts = towns.map(startsIn);
      if (towns.length > 1 && starts.every(Boolean)) {
        const mine = towns.map((s) => filled()[s.id]?.name), all = mine[0] && mine.every((n) => n === mine[0]); // this page used to fill in the same town everywhere
        towns.forEach((s, i) => { if (all || filled()[s.id] === undefined) { filled()[s.id] = starts[i]; used = true; } });
      }
      // An app from someone else never gets a town, key or calendar by itself: the person fills it in.
      if (!app.shared && !app.remix) for (const s of setup) if (filled()[s.id] === undefined && known[same(s)] !== undefined) { filled()[s.id] = known[same(s)]; used = true; }
      if (setup.some((s) => s.type === 'account' || s.type === 'link' && reads(s) === 'calendar') && live && !services) fetch(live + '/services').then((r) => r.json()).then((d) => { services = d.services; draw(); }).catch(() => {});
      draw(); if (used || (first && setup.some((s) => filled()[s.id] !== undefined))) save();
    },
    async ask(id, request, answer) {
      const at = app, q = JSON.parse(request), was = asked; let d; asked = true; if (!was) draw();
      try { d = await post('/get', { ...q, zone }); } catch { d = { error: navigator.onLine === false ? 'offline' : 'failed' }; }
      if (at !== app) return; answer(id, d.error ? { error: d.error } : { data: d.data });
      const using = setup.filter((s) => secret(s) && q.keys?.[s.id] && q.keys[s.id] === filled()[s.id]?.$), before = using.map((s) => tried[s.id]?.ok).join();
      if (d.error) troubles.set(q.u, { error: d.error, detail: d.detail || '', request: q.u }); else { working = true; troubles.delete(q.u); }
      // The website answered, so what was connected works, or it was refused.
      if (d.error === 'key') for (const s of using) { tried[s.id] = { ok: false, why: d.why }; if (known[same(s)]?.$ === filled()[s.id].$) { delete known[same(s)]; keep('known', known); } }
      else if (!d.error || ['notfound', 'empty'].includes(d.error)) for (const s of using) if (!tried[s.id]?.ok) tried[s.id] = { ok: true };
      if (before !== using.map((s) => tried[s.id]?.ok).join()) draw(); else status();
    },
    // Tries the requests of a new app that need no account yet. Returns what is wrong, for Claude to repair, or ''.
    async probe(requests) {
      if (!live) return '';
      const wrong = await Promise.all(requests.slice(0, 4).map(async (r) => { const q = JSON.parse(r); if (q.m !== 'GET') return ''; try { const d = await post('/get', { ...q, zone }); return d.error && d.detail && d.error !== 'offline' ? `net.get ${q.u} gives the error "${d.error}": ${d.detail}${['busy', 'key'].includes(d.error) ? ' This website refuses our shared server. Use another source.' : ''}` : ''; } catch { return ''; } }));
      return wrong.filter(Boolean).join('\n').slice(0, 2500);
    },
    async pass() { const p = load('pass', null); if (p?.zone === zone && p.live === live && p.line) return p; const d = await post('/deck', { zone }), n = { deck: d.deck, line: d.line, zone, live }; keep('pass', n); return n; },
    // What Claude has to know when the person asks why something doesn't work.
    report: () => !app ? '' : [
      ...setup.map((s) => { const v = filled()[s.id], t = tried[s.id]; return `- "${s.label}": ` + (v === undefined ? 'the person has not filled this in yet' : refused(s) ? 'does not work. ' + wrong(s, t) : secret(s) && t?.ok ? 'connected, works' : 'filled in'); }),
      ...[...troubles.values()].map((t) => `- Request ${t.request.split('?')[0]}: error "${t.error}" ${t.detail}`), ...(working && !troubles.size ? ['- Live data arrives in the preview on the page'] : [])
    ].join('\n').slice(0, 1500),
    box, address: live
  };
}
