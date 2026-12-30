// The Studio Toaster page on toastygear.com: idea to Playdeck app, or to a part to print.
// The theme template holds the words and the markup; this file, loaded from the same commit as the rest of the
// repository, makes it work. Claude is asked by the Toaster API (address in data-api), which counts free tries and credits ("slices" in the API).
import { connect, usesNet, websites } from './connect.js';
const BASE = new URL('..', import.meta.url), root = document.querySelector('.tst'), $ = (id) => root.querySelector('#st-' + id);
const API = root.dataset.api.replace(/\/$/, ''), ACORN = 'https://cdn.jsdelivr.net/npm/acorn@8.15.0/dist/acorn.js';
// All made by typing one line on this page.
const EXAMPLES = [
  ['launch-checklist', 'Launch checklist', 'Made with one sentence: “A launch checklist for my workday. Each key is one of my four tasks. When all four are done, I press the knob and a rocket takes off.”'],
  ['meeting-meter', 'Meeting meter', 'Made with one sentence: “A meeting meter that shows what our meeting costs while it runs. The knob sets how many people are in the room.”'],
  ['record-player', 'Record player', 'Made with one sentence: “A record player for my music. Keys for previous, next, mute and play. The knob is the volume.”'],
  ['weather', 'Weather', 'The weather outside, hour by hour. Turn the knob to look ahead, press it to go back to now. Data: MET Norway.'],
  ['stock-ticker', 'My stocks', 'Four stocks, one on each key. Press a key for the big view, turn the knob for the next one.'],
  ['next-meeting', 'Next meeting', 'Counts down to your next meeting. Turn the knob to see what comes after it.'],
  ['egg-timer', 'Egg timer', 'Pick soft, jammy, medium or hard with a key. Turn the knob to add time, press it to pause.'],
  ['melty', 'Melty', 'A slice of toast that likes company. The keys give butter, jam, a dance and a nap. Turn the knob to toast, press it for a cuddle.'],
  ['planet-guard', 'Planet guard', 'Turn the knob to swing the shield and stop the meteors. Eight blocks charge a shockwave: press the knob to let it go.'],
  ['focus-plant', 'Focus plant', 'Turn the knob to set the minutes and press it. Your plant grows while you focus, and blooms when you are done.'],
  ['zoom-buttons', 'Zoom buttons', 'Microphone, camera, raise hand and chat on the keys, volume on the knob. Press the knob to choose Mac or Windows.'],
  ['glow-clock', 'Glow clock', 'Turn the knob for another clock, press it for 12 or 24 hours. The bottom right key changes the color.'],
  ['water-glass', 'Water glass', 'One key adds a glass, one adds two. The bottom keys take one back and show your week. Press the knob to set your goal.']];

// The first three play by themselves on the display. A step: [words under the Playdeck, what happens, how long to watch].
// k1 to k4 is a key, turn is one click of the knob, press is the knob, x600 lets time run 600 times faster for that step.
const DEMOS = [
  [['Four tasks for today, one on each key.', '', 2200], ['Done? Press its key.', 'k1', 1000], ['', 'k2', 800], ['', 'k4', 800], ['', 'k3', 1600],
    ['All four done. Press the knob.', '', 1500], ['', 'press', 2600], ['Lift-off!', '', 6200]],
  [['What does a meeting cost?', '', 2000], ['Turn the knob to add people.', 'turn', 450], ['', 'turn', 450], ['', 'turn', 450], ['', 'turn', 1900],
    ['Press it to start.', 'press', 2600], ['Half an hour later…', 'x600', 3000], ['That was an expensive chat.', 'press', 3200]],
  [['Your music, on a record.', '', 1800], ['Press play and the needle drops.', 'k4', 2800], ['Skip to the next song.', 'k2', 1700], ['', 'k2', 1900],
    ['Turn the knob for the volume.', 'turn', 500], ['', 'turn', 500], ['', 'turn', 1600], ['It works with the music on your computer.', '', 2800]]];

const get = (k, d) => { try { return JSON.parse(localStorage.getItem('studio-' + k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem('studio-' + k, JSON.stringify(v)); } catch { /* private window */ } };
const text = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.text(); };
const script = (u) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = no; document.head.append(s); });
const say = (el, s, plans) => {
  el.hidden = !s; el.textContent = s || '';
  if (!plans) return;
  const link = (t, h) => { const a = document.createElement('a'); a.href = h; a.textContent = t; el.append(' ', a); };
  link('See plans', '#plans'); if (!signedIn) link('Sign in', root.dataset.login);
};

// ---- the Toaster API ----
let token, visitor, signedIn = false;
// Signed-in customers get a short-lived token from the store, so the API can find their credits.
async function headers(extra) {
  if (token === undefined) {
    token = '';
    try { const r = await fetch('/apps/toaster/token', { credentials: 'same-origin', headers: { Accept: 'application/json' } }); if (r.ok) token = (await r.json()).token || ''; } catch { /* not signed in */ }
  }
  if (!visitor) {
    // The same id as the older Toaster page, so free tries are counted once.
    try { visitor = localStorage.getItem('toaster_vid') || ''; } catch { visitor = ''; }
    if (!/^[A-Za-z0-9-]{16,64}$/.test(visitor)) { visitor = crypto.randomUUID(); try { localStorage.setItem('toaster_vid', visitor); } catch { /* private window */ } }
  }
  return { ...extra, 'X-Toaster-Visitor': visitor, ...(token ? { 'X-Toaster-Token': token } : {}) };
}
function quota(d) {
  if (!d || typeof d.remaining !== 'number') return;
  signedIn = !!d.signedIn;
  const parts = signedIn && typeof d.slices === 'number' ? [d.slices + (d.slices === 1 ? ' credit' : ' credits')] : [];
  parts.push(d.remaining > 0 ? d.remaining + (d.remaining === 1 ? ' free try' : ' free tries') + ' left today' : 'No free tries left today');
  $('left').textContent = $('part-left').textContent = parts.join(' · ');
}
async function api(body) {
  const r = await fetch(API + '/generate', { method: 'POST', headers: await headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({})); quota(d);
  if (!r.ok) throw Object.assign(new Error(d.error || 'upstream'), { code: d.error });
  return d;
}
const TROUBLE = {
  limit: ['You’ve used today’s free tries. Pick a plan to keep going, or come back tomorrow.', 1],
  no_slices: ['You’re out of credits. Top up with a plan to keep going.', 1],
  busy: ['Studio Toaster is very busy today. Please try again tomorrow.'],
  build: ['This one didn’t turn out well. Try saying it a little differently.']
};
const trouble = (el, e) => { const t = TROUBLE[e.code] || ['Something went wrong. Please try again.']; say(el, t[0], t[1]); };
let busy = false;
const lock = (on) => { busy = on; root.querySelectorAll('form.ask button,form.change button').forEach((b) => { b.disabled = on; }); };

// ---- the virtual Playdeck ----
let deck, sources, now = null, mine = get('apps', []);
const NICE = { playpause: 'Play or pause', next: 'Next', previous: 'Previous', stop: 'Stop', volumeup: 'Volume up', volumedown: 'Volume down', mute: 'Mute' };
let gone;
const wires = connect({ live: root.dataset.live, spot: $('about'), reload: (a) => { if (a.own) put('apps', mine); if (a === now && deck) load(a); }, repair: (t) => mend(t) });
const events = (e) => {
  if (e.type === 'ready' && now) wires.ready(e.setup);
  if (e.type === 'net') wires.ask(e.id, e.request, (id, a) => deck.reply(id, a));
  if (e.type === 'error') { halt(); say($('say'), 'This app stopped: ' + e.message); }
  if (e.type === 'save' && now && !demo) { now.saved = e.text; if (now.own) put('apps', mine); }
  if (e.type === 'keys') {
    $('pressed').textContent = 'On your computer: ' + (NICE[e.what] || e.what.split('+').map((k) => k[0].toUpperCase() + k.slice(1)).join(' + '));
    clearTimeout(gone); gone = setTimeout(() => { $('pressed').textContent = ''; }, 2500);
  }
};
function open(app, fresh) {
  halt(); say($('say')); if (!fresh) $('steps').hidden = true; load(app);
}
function load(app) {
  now = app; $('pressed').textContent = '';
  $('name').textContent = app.name; $('about').textContent = app.about; $('code').textContent = app.code;
  const filled = wires.before(app); deck.load(app.code, app.saved || '', true, filled, wires.live());
  root.querySelectorAll('#st-starters button,#st-mine button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === app.id));
}
let angle = 0;
const turn = (d) => { angle += d * 18; $('knob').firstElementChild.style.setProperty('--a', angle + 'deg'); deck?.turn(d); };
const key = (n, down) => { root.querySelector(`[data-k="${n}"]`).classList.toggle('on', down); deck?.key(n, down); };
const push = () => { $('knob').classList.add('on'); setTimeout(() => $('knob').classList.remove('on'), 120); deck?.press(); };
root.querySelectorAll('.key').forEach((b) => {
  const n = +b.dataset.k; let down = false;
  const up = () => { if (down) { down = false; key(n, false); } };
  b.addEventListener('pointerdown', () => { down = true; key(n, true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, up));
  b.addEventListener('click', (e) => { if (e.detail === 0) { key(n, true); setTimeout(() => key(n, false), 100); } });
});
{
  const k = $('knob'); let last = null, moved = 0, rest = 0, wheel = 0;
  const at = (e) => { const r = k.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
  k.addEventListener('pointerdown', (e) => { k.setPointerCapture(e.pointerId); last = at(e); moved = rest = 0; });
  k.addEventListener('pointermove', (e) => { if (last === null) return; let d = at(e) - last; d = ((d + 540) % 360) - 180; last = at(e); moved += Math.abs(d); rest += d; while (Math.abs(rest) >= 18) { const s = Math.sign(rest); rest -= s * 18; turn(s); } });
  k.addEventListener('pointerup', () => { if (last !== null && moved < 14) push(); last = null; });
  k.addEventListener('pointercancel', () => { last = null; });
  k.addEventListener('click', (e) => { if (e.detail === 0) push(); });
  k.addEventListener('wheel', (e) => { e.preventDefault(); wheel += e.deltaY; if (Math.abs(wheel) > 30) { turn(wheel > 0 ? 1 : -1); wheel = 0; } }, { passive: false });
  k.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); turn(d); } });
}
// ---- the demo: the display plays three apps, one after the other, until someone takes over ----
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let demo = null, starters = [], seen = true, reading = false, tapped;
const demoApps = $('demo-apps'), demoGo = $('demo-go'), demoSay = $('demo-say');
const tell = (s) => { demoSay.textContent = s; if (!still) demoSay.animate([{ opacity: 0 }, { opacity: 1 }], 250); };
const goes = () => { const on = !!demo && !demo.paused; demoGo.classList.toggle('on', on); demoGo.setAttribute('aria-label', on ? 'Pause the demo' : 'Play the demo'); };
const tap = (el) => { clearTimeout(tapped); root.querySelectorAll('.tap').forEach((x) => x.classList.remove('tap')); el.classList.add('tap'); tapped = setTimeout(() => el.classList.remove('tap'), 420); };
const act = (what) => {
  deck.speed = what[0] === 'x' ? +what.slice(1) : 1;
  if (what[0] === 'k') { const n = +what[1]; tap(root.querySelector(`[data-k="${n}"]`)); key(n, true); setTimeout(() => key(n, false), 160); }
  if (what === 'turn' || what === 'press') { tap($('knob')); if (what === 'turn') turn(1); else push(); }
};
function play(i) {
  const steps = DEMOS[i]; starters[i].saved = '';
  demo = { i, steps, n: -1, left: 0, spent: 0, from: performance.now(), total: steps.reduce((s, x) => s + x[2], 0) };
  load(starters[i]); goes();
  [...demoApps.children].forEach((b, n) => { b.setAttribute('aria-pressed', n === i); b.firstElementChild.style.transform = 'scaleX(0)'; });
}
function halt() {
  if (!demo) return;
  demo = null; if (deck) { deck.speed = 1; deck.paused = false; }
  tell('Your turn. Press the keys and turn the knob.'); goes();
  [...demoApps.children].forEach((b) => { b.setAttribute('aria-pressed', false); b.firstElementChild.style.transform = 'scaleX(0)'; });
}
let before = 0;
const run = (t) => {
  const ms = Math.min(100, t - before); before = t; requestAnimationFrame(run);
  if (!demo) return;
  const on = !demo.paused && seen && !box.open; deck.paused = !on && t - demo.from > 500; if (!on) return;   // half a second is enough to draw the first screen
  demo.left -= ms; demo.spent += ms;
  demoApps.children[demo.i].firstElementChild.style.transform = `scaleX(${Math.min(1, demo.spent / demo.total)})`;
  if (demo.left > 0) return;
  const next = demo.steps[++demo.n];
  if (!next) return play(reading ? demo.i : (demo.i + 1) % DEMOS.length);   // someone reading about an app keeps that app
  if (next[0]) tell(next[0]);
  act(next[1]); demo.left = next[2];
};
demoGo.onclick = () => { if (!demo) play(Math.max(0, starters.slice(0, DEMOS.length).indexOf(now))); else { demo.paused = !demo.paused; goes(); } };
new IntersectionObserver((e) => { seen = e[e.length - 1].intersectionRatio > .3; }, { threshold: [0, .3, .6] }).observe(root.querySelector('.case'));
['pointerdown', 'click', 'keydown', 'wheel'].forEach((t) => $('deck').addEventListener(t, (e) => { if (e.target.closest('.key,.knob,.knobs') && !(t === 'keydown' && e.key === 'Tab')) halt(); }, { capture: true, passive: true }));
{
  const about = root.querySelector('.show .result');
  about.addEventListener('pointerenter', () => { reading = true; }); about.addEventListener('pointerleave', () => { reading = false; });
  ['click', 'focusin'].forEach((t) => about.addEventListener(t, halt, true));
}

$('ccw').onclick = () => turn(-1); $('cw').onclick = () => turn(1); $('push').onclick = push;
$('restart').onclick = () => { if (now) { now.saved = ''; if (now.own) put('apps', mine); open(now); } };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(now.code); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Select it and copy'; } setTimeout(() => { $('copy').textContent = 'Copy the code'; }, 1800); };
const chip = (a) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = a.name; b.dataset.id = a.id; b.setAttribute('aria-pressed', now === a); b.onclick = () => open(a); return b; };
const chips = () => { $('mine-box').hidden = !mine.length; $('mine').replaceChildren(...mine.map(chip)); };

// ---- upload over USB: the Studio firmware once, then apps in a second ----
// Closed until the firmware has run on real Playdecks: data-upload="open" opens it for everyone, ?upload=test for one visit.
const UP = root.dataset.upload === 'open' || new URLSearchParams(location.search).get('upload') === 'test', box = $('up');
const usesKeys = (code) => /\bkeys\s*\.\s*(send|media)\b/.test(code);
const upStep = (which, note, bad) => {
  root.querySelectorAll('#st-up [data-up]').forEach((el) => { el.hidden = !el.dataset.up.split(' ').includes(which); });
  const n = $('up-note'); n.hidden = !note; n.textContent = note || ''; n.classList.toggle('bad', !!bad);
};
let usbReady;
$('upload').onclick = () => {
  if (!now) return;
  if (usesNet(now.code) && UP) { if (!wires.live() || wires.missing().length || wires.wrong()) return wires.show(); }
  talks.hidden = !usesNet(now.code); talks.textContent = 'This app gets its data over your Wi-Fi from ' + (websites(now.code).join(', ') || 'the link you connected') + '.';
  $('up-app').textContent = now.name; $('allow').hidden = !usesKeys(now.code); $('allow-ok').checked = false;
  upStep(!UP ? 'soon' : 'serial' in navigator ? 'start' : 'other'); box.showModal();
  if (UP) usbReady ??= script(new URL('runtime/install.js', BASE).href);
};
root.querySelectorAll('#st-up [data-close]').forEach((b) => { b.onclick = () => box.close(); });
box.onclick = (e) => { if (e.target === box) box.close(); };
const talks = document.createElement('p'); talks.id = 'st-talks'; $('choose').parentElement.before(talks);
// An app with live data shows what happens on the Playdeck, up to the first real answer from the internet.
const make = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const trail = make('<ul id="st-trail" data-up="none" hidden><li data-t="usb"></li><li data-t="wifi"></li><li data-t="app"></li><li data-t="data"></li></ul>');
const wifi = make(`<div data-up="wifi" hidden><p>Pick your network. Your Playdeck uses 2.4 GHz Wi-Fi. Your computer doesn’t have to be on the same one.</p><div class="nets"></div>
<form><label data-name>Name of the network<input name="net" maxlength="32" autocomplete="off" spellcheck="false"></label><label data-pw>Password<input name="pw" type="password" maxlength="64" autocomplete="off"></label><label class="see" data-pw><input name="see" type="checkbox"> Show the password</label><div class="acts"><button class="btn">Connect</button><button class="btn line" type="button" data-scan>Look again</button><button class="btn line" type="button" data-close>Close</button></div></form></div>`);
const check = make('<div data-up="check nodata" hidden><p></p><div class="acts" data-up="nodata" hidden><button class="btn" type="button" data-do="again">Try again</button><button class="btn line" type="button" data-do="wifi">Change Wi-Fi</button><button class="btn line" type="button" data-close>Close</button></div><small></small></div>');
const live = make('<div data-up="live" hidden><p></p><div class="acts"><button class="btn" type="button" data-close>Done</button><button class="btn line" type="button" data-do="wifi">Change Wi-Fi</button></div></div>');
box.querySelector('[data-up=busy]').before(trail); $('up-note').before(wifi, check, live);
{ const t = box.querySelectorAll('#st-up-title [data-up]'); t[0].dataset.up += ' wifi check nodata'; if (t[1]) t[1].dataset.up += ' live'; }
[wifi, check, live].forEach((x) => { x.querySelector('[data-close]').onclick = () => box.close(); });
const mark = (t, state, text) => { const li = trail.querySelector(`[data-t=${t}]`); li.className = state; li.textContent = text; };
const quote = (t) => '“' + t + '”';
// Resolves when the person closes the window, so nothing keeps waiting.
const shut = () => new Promise((d) => box.addEventListener('close', () => d(null), { once: true }));
const pressed = (el) => Promise.race([shut(), new Promise((d) => el.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => d(b.dataset.do); }))]);

// Lets the person pick a network. true when the Playdeck is on Wi-Fi, false when they closed the window.
async function pickWifi(usb, before) {
  const form = wifi.querySelector('form'), f = form.elements, go = form.querySelector('.btn'), list = wifi.querySelector('.nets'), closed = shut(); let open = true, nets = [], net = null; closed.then(() => { open = false; });
  const choose = (n, focus) => {
    net = n; form.hidden = !n; if (!n) return; list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.net === n));
    form.querySelector('[data-name]').hidden = !n.other; form.querySelectorAll('[data-pw]').forEach((x) => { x.hidden = !n.locked; }); f.net.value = n.other ? '' : n.name; f.pw.value = ''; if (focus) (n.other ? f.net : n.locked ? f.pw : go).focus();
  };
  const other = { name: '', locked: true, other: true };
  const scan = async () => {
    upStep('wifi', 'Looking for networks…'); form.hidden = true; list.replaceChildren();
    nets = await usb.networks().catch(() => []); if (!open) return;
    list.replaceChildren(...[...nets, other].map((n) => { const b = document.createElement('button'); b.type = 'button'; b.net = n; b.textContent = n.other ? 'Another network' : n.name; if (n.name && !n.locked) b.append(Object.assign(document.createElement('span'), { textContent: 'no password' })); b.onclick = () => { upStep('wifi'); choose(n, true); }; return b; }));
    const old = nets.find((n) => n.name === before?.name);
    upStep('wifi', !before?.name ? '' : old ? `${quote(before.name)} didn’t let your Playdeck in. Type its password again, or pick another network.` : `Your Playdeck can’t see ${quote(before.name)} here. Pick another network.`, !!before?.name); if (old) choose(old, true);
    if (!nets.length) { upStep('wifi', 'Your Playdeck doesn’t see any networks. Move it closer to your router and look again, or type the name.', true); choose(other); }
  };
  f.see.checked = false; f.pw.type = 'password'; f.see.onchange = () => { f.pw.type = f.see.checked ? 'text' : 'password'; };
  form.querySelector('[data-scan]').onclick = scan; mark('wifi', 'now', 'Connect to Wi-Fi'); await scan();
  for (;;) {
    const sent = await Promise.race([closed, new Promise((d) => { form.onsubmit = (e) => { e.preventDefault(); d(true); }; })]);
    if (!sent || !open) return false;
    const name = f.net.value.trim(), pw = net.locked ? f.pw.value : '';
    if (!name) { upStep('wifi', 'Type the name of your network.', true); continue; }
    if (net.locked && !net.other && pw.length < 8) { upStep('wifi', 'A Wi-Fi password has at least 8 characters.', true); f.pw.focus(); continue; }
    go.disabled = true; upStep('wifi', `Connecting to ${quote(name)}…`); let s;
    try { await usb.wifi(name, pw); await new Promise((d) => setTimeout(d, 1500)); s = await usb.online(25000); } finally { go.disabled = false; }
    if (!open) return false;
    if (s.state === 'ok') { f.pw.value = ''; mark('wifi', 'done', 'On Wi-Fi ' + quote(name)); return true; }
    upStep('wifi', nets.some((n) => n.name === name) ? 'That didn’t work. Check the password. Capitals count.' : `Your Playdeck can’t find ${quote(name)}. Check the name, and that it is a 2.4 GHz network.`, true); f.pw.focus();
  }
}
// Listens to the Playdeck until live data arrives, or until it is clear that it won't. { ok } or { why, text, fine, app }
async function arrived(usb, said, closed) {
  let from = 0, last = null, offline = 0; const end = Date.now() + 60000; let open = true; closed.then(() => { open = false; });
  while (open && Date.now() < end) {
    for (; from < said.length; from++) {
      const [what, , how, free, least] = said[from].split(' ');
      if (what === '@stopped') return { text: 'The app stopped: ' + said[from].split(' ').slice(2).join(' '), app: true };
      if (what !== '@data') continue;
      if (how === 'ok') return { ok: true };
      last = { how, free, least }; if (how === 'offline') offline++;
      if (!['offline', 'busy'].includes(how) || offline > 3) { offline = 9; break; }
    }
    if (offline === 9 || (last && !['offline', 'busy'].includes(last.how))) break;
    if (usb.gone) return { text: 'Your Playdeck was unplugged. Plug it back in and upload the app again.', gone: true };
    await new Promise((d) => setTimeout(d, 250));
  }
  if (!open) return null;
  const fine = last ? `For support: ${last.how} ${last.free} ${last.least}` : 'For support: no answer';
  if (last?.how === 'key') return { text: 'One of your accounts or links doesn’t work anymore. Check it on this page.', fine, page: true };
  if (last?.how === 'setup') return { text: 'Your Playdeck misses a step of this app. Finish the steps on this page, then upload it again.', fine, page: true };
  if (last?.how === 'busy') return { text: 'The website is busy. Your Playdeck keeps trying by itself.', fine };
  if (last && last.how !== 'offline') return { text: 'The website answered, but not with what this app needs. Try the app on this page first.', fine };
  const s = await usb.online(6000).catch(() => ({ state: 'failed', name: '' }));
  if (s.state !== 'ok') return { text: `Your Playdeck lost ${s.name ? quote(s.name) : 'Wi-Fi'}. Move it closer to your router, or pick another network.`, fine };
  if (last && +last.least < 16000) return { text: 'Your Playdeck is on Wi-Fi, but this app leaves too little memory to get live data. Ask for a simpler version: fewer screens, fewer things at once.', fine, app: true };
  return { text: `Your Playdeck is on ${quote(s.name)}, but the internet doesn’t answer there. Networks in offices and hotels often block devices. A hotspot on your phone usually works.`, fine };
}
$('choose').onclick = async () => {
  const app = now, allowed = $('allow-ok').checked, net = usesNet(app.code);
  if (usesKeys(app.code) && !allowed) return upStep('start', 'This app presses keys on your computer. Tick the box to allow that.', true);
  let usb, id; const closed = shut(), said = []; let open = true; closed.then(() => { open = false; });
  try {
    await usbReady;
    usb = await PlaydeckUsb.connect();
    if (usb.version !== root.dataset.firmwareVersion) { await usb.close(); usb = null; return upStep('first'); }
    trail.dataset.up = net ? 'busy wifi check nodata live' : 'none';
    if (net) {
      mark('usb', 'done', 'Playdeck found'); mark('wifi', 'now', 'Connecting to Wi-Fi'); mark('app', '', 'Send ' + quote(app.name)); mark('data', '', 'Get your live data'); $('bar').removeAttribute('value'); upStep('busy');
      await usb.menu(); await usb.live(wires.address, await wires.pass());
      const s = await usb.online(15000); if (!open) return;
      if (s.state === 'ok') mark('wifi', 'done', 'On Wi-Fi ' + quote(s.name)); else if (!(await pickWifi(usb, s))) return;
      mark('app', 'now', 'Sending ' + quote(app.name)); usb.onLine = (l) => said.push(l);
    }
    upStep('busy'); $('bar').value = 0;
    id = await usb.install({ name: app.name, code: app.code, usesKeys: usesKeys(app.code), setup: net || wires.setup().length ? wires.values() : null }, (part) => { $('bar').value = part; });
    if (!net) return upStep('done');
    mark('app', 'done', quote(app.name) + ' is on your Playdeck');
    for (;;) {
      let r = { later: true };
      if (wires.asks()) { mark('data', 'now', 'Getting your live data'); check.querySelector('p').textContent = 'This takes up to a minute the first time.'; check.querySelector('small').textContent = ''; upStep('check'); r = await arrived(usb, said, closed); }
      if (!open || !r) return;
      if (r.ok || r.later) {
        mark('data', r.ok ? 'done' : '', r.ok ? 'Your live data arrived' : 'It gets live data when you use it');
        live.querySelector('p').textContent = `${app.name} is running now. Hold the knob for a second to see all your apps.`; upStep('live');
      } else {
        mark('data', 'bad', 'No live data yet'); check.querySelector('p').textContent = r.text; check.querySelector('small').textContent = r.fine || ''; upStep('nodata');
        check.querySelector('[data-do=wifi]').hidden = !!(r.app || r.page || r.gone); if (r.gone) check.querySelector('.acts').hidden = true;
        if (r.page) closed.then(() => wires.show());
      }
      const what = await pressed(r.ok || r.later ? live : check); if (!what || !open) return;
      if (what === 'wifi') { await usb.menu(); if (!(await pickWifi(usb))) return; }
      said.length = 0; await usb.run(id);
    }
  } catch (e) {
    if (e.name === 'NotFoundError') return upStep('start');
    if (open) upStep('start', e.name === 'InvalidStateError' || e.name === 'NetworkError' ? 'Another tab or program is using your Playdeck. Close it and try again.' : e.message || 'Something went wrong. Unplug your Playdeck, plug it back in and try again.', true);
  } finally { await usb?.close(); }
};
// The same installer as the Firmware Library (ESP Web Tools). The area with saved settings (0x9000 to 0xE000) is never written.
let flasher;
async function studioFirmware() {
  await import('https://unpkg.com/esp-web-tools@10.5.2/dist/web/install-button.js?module');
  const r = await fetch(root.dataset.firmware); if (!r.ok) throw new Error('download');
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length < 0x10000 || b[0] !== 0xe9 || b[0x8000] !== 0xaa || b[0x8001] !== 0x50) throw new Error('not a firmware file');
  let end = b.length; while (end > 0xe000 && b[end - 1] === 0xff) end--; end = Math.min(Math.ceil(end / 16) * 16, b.length);
  const url = (d, type) => URL.createObjectURL(new Blob([d], { type }));
  const el = document.createElement('esp-web-install-button'), go = document.createElement('button'); go.slot = 'activate'; go.type = 'button'; el.append(go);
  el.setAttribute('manifest', url(JSON.stringify({ name: 'Studio Toaster', version: root.dataset.firmwareVersion, new_install_prompt_erase: true, new_install_improv_wait_time: 0, builds: [{ chipFamily: 'ESP32-S3', parts: [{ path: url(b.slice(0, 0x9000), 'application/octet-stream'), offset: 0 }, { path: url(b.slice(0xe000, end), 'application/octet-stream'), offset: 0xe000 }] }] }), 'application/json'));
  el.hidden = true; document.body.append(el); await el.updateComplete;
  // The installer opens its own window under ours, so ours steps aside until it closes.
  new MutationObserver((records) => records.forEach((x) => x.addedNodes.forEach((n) => { if (n.localName === 'ewt-install-dialog') { box.close(); n.addEventListener('closed', () => { upStep('again'); box.showModal(); }, { once: true }); } }))).observe(document.body, { childList: true });
  return go;
}
$('first-get').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true; upStep('first', 'Getting Studio ready…');
  try { flasher ??= await studioFirmware(); upStep('flash'); } catch { flasher = undefined; upStep('first', 'Studio didn’t download. Check your connection and try again.', true); }
  b.disabled = false;
};
$('flash').onclick = () => flasher.click();   // from the click itself, or the browser won't show its list of devices
$('retry').onclick = () => upStep('start');
$('reflash').onclick = $('fix').onclick = () => upStep('first');

// ---- idea to app ----
const answer = (m) => { if (m.role !== 'assistant') return m; const a = JSON.parse(m.content); return { role: 'assistant', content: `${a.name} | ${a.about}\n\`\`\`js\n${a.code}\n\`\`\`` }; };
// 3: this page can give apps live data, so Claude gets the guide that explains it.
const LOOK = root.dataset.live ? 3 : 2;
async function askApp(messages, repair) {
  const d = await api({ kind: 'app', look: LOOK, repair, messages: messages.map(answer) }), cut = d.summary.indexOf('|');
  return d.code ? { name: cut > 0 ? d.summary.slice(0, cut) : 'My app', about: d.summary.slice(cut + 1).trim(), code: d.code } : { name: '', about: d.summary, code: '' };
}
// Claude looks at four screens of the app it just made and improves the look.
const lookAt = (messages, shots) => api({ kind: 'app', look: LOOK, screens: PlaydeckPlayer.sheet(shots), messages: [...messages.map(answer), { role: 'user', content: 'The screens, row by row: ' + shots.map((s) => s.when).join('; ') + '.' }] }).then((d) => d.review || '');
// The theme's list may still have the three steps from before "Polishing the look".
if ($('steps').children.length === 3) { const li = document.createElement('li'); li.textContent = 'Polishing the look'; $('steps').lastElementChild.before(li); }
const step = (s) => {
  const i = ['writing', 'checking', 'polishing', 'ready'].indexOf(s === 'fixing' ? 'writing' : s); $('steps').hidden = false;
  [...$('steps').children].forEach((li, n) => { li.className = n < i || s === 'ready' ? 'done' : n === i ? 'now' : ''; });
  $('steps').firstElementChild.textContent = s === 'fixing' ? 'Fixing something we found' : 'Writing your app';
};
async function toast(messages, old, repair) {
  if (busy || !deck) return; lock(true); say($('say'));
  try {
    const r = await PlaydeckWorkflow.makeApp({ messages, onStep: step, ask: askApp, look: repair ? undefined : lookAt, repair, probe: wires.probe, check: (code) => PlaydeckPlayer.check(sources, code) });
    if (r.refused) { $('steps').hidden = true; say($('say'), r.about || 'We can’t make that one. Try another idea.'); return; }
    step('ready');
    const a = { id: old?.own ? old.id : 'my-' + Date.now(), own: true, name: r.name, about: r.about, code: r.code, messages: r.messages.slice(-2), saved: '', filled: old?.filled ? { ...old.filled } : undefined };
    mine = [a, ...mine.filter((m) => m.id !== a.id)].slice(0, 12); put('apps', mine); chips(); open(a, true);
    return true;
  } catch (e) { $('steps').hidden = true; trouble($('say'), e); } finally { lock(false); }
}
const history = (a) => a.messages || [{ role: 'user', content: 'My idea: ' + a.name + '. ' + a.about }, { role: 'assistant', content: JSON.stringify({ name: a.name, about: a.about, code: a.code }) }];
const mend = (t) => now && toast([...history(now), { role: 'user', content: `The app works, but its live data does not. ${t.request} gives the error "${t.error}": ${t.detail}\nFix that and return the complete app.` }], now, true);
$('ask').onsubmit = async (e) => { e.preventDefault(); const t = $('idea').value.trim(); if (t && await toast([{ role: 'user', content: 'My idea: ' + t }])) { $('idea').value = ''; put('draft', ''); } };
$('change').onsubmit = async (e) => {
  e.preventDefault(); const t = $('tweak').value.trim(); if (!t || !now) return;
  if (await toast([...history(now), { role: 'user', content: 'Change this: ' + t }], now)) $('tweak').value = '';
};
$('idea').value = get('draft', ''); $('idea').oninput = () => put('draft', $('idea').value);

// ---- idea to part: the API answers with OpenSCAD, this browser builds it ----
const PARTS = [
  ['Pen holder', 'A six-sided pen holder, 80 mm tall and 75 mm wide.', 'height=80; width=75; wall=2.4; floor_h=4;\ndifference(){ cylinder(h=height,d=width/cos(30),$fn=6); translate([0,0,floor_h]) cylinder(h=height,d=(width-2*wall)/cos(30),$fn=6); }'],
  ['Cable clip', 'Holds a 6 mm cable on the edge of a desk. One screw.', 'cable=6; wall=3; w=14; $fn=64;\ndifference(){ union(){ cylinder(h=w,d=cable+2*wall); translate([0,-(cable/2+wall),0]) cube([26,wall,w]); } translate([0,0,-1]) cylinder(h=w+2,d=cable); translate([-1.6,0,-1]) cube([3.2,20,w+2]); translate([18,0,w/2]) rotate([90,0,0]) cylinder(h=30,d=4.2,center=true); }']
];
let part = null, view = null;
async function build(code) {
  const { createOpenSCAD } = await import('https://cdn.jsdelivr.net/npm/openscad-wasm-prebuilt@1.2.0/dist/openscad.js');
  const log = [], scad = await createOpenSCAD({ noInitialRun: true, print: (l) => log.push(l), printErr: (l) => log.push(l) }), inst = scad.getInstance();
  inst.FS.writeFile('/in.scad', code);
  try { inst.callMain(['/in.scad', '--enable=manifold', '-o', '/out.stl']); } catch (e) { log.push(String(e)); }
  let stl = ''; try { stl = inst.FS.readFile('/out.stl', { encoding: 'utf8' }); } catch { /* nothing built */ }
  return { stl: stl.length > 100 ? stl : '', log: log.join('\n') };
}
async function show(stl) {
  const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/+esm'), { OrbitControls } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js/+esm');
  const n = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap((m) => [+m[1], +m[3], -m[2]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(n, 3)); g.computeVertexNormals(); g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere();
  if (!view) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 4 / 3, .1, 5000), light = new THREE.DirectionalLight(0xffffff, 2.2);
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); $('stage').append(r.domElement); light.position.set(1, 2, 1.5); s.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.6), light);
    const o = new OrbitControls(cam, r.domElement); view = { r, s, cam, o };
    const size = () => { const b = $('stage'); if (!b.clientWidth) return; r.setSize(b.clientWidth, b.clientHeight, false); cam.aspect = b.clientWidth / b.clientHeight; cam.updateProjectionMatrix(); };
    const seen = new ResizeObserver(size); seen.observe($('stage')); size();
    r.setAnimationLoop(() => { o.update(); r.render(s, cam); });
  }
  if (view.mesh) view.s.remove(view.mesh);
  view.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xfe5d03, roughness: .55 })); view.s.add(view.mesh);
  const d = g.boundingSphere.radius * 2.6; view.cam.position.set(d * .7, d * .65, d * .85); $('stage-note').hidden = true;
}
const scad = (r) => ({ role: 'assistant', content: `${r.about}\n\`\`\`openscad\n${r.code}\n\`\`\`` });
async function makePart(messages, ready) {
  if (busy) return; lock(true); say($('part-say'), 'Building your add-on…');
  try {
    let r = ready, out;
    for (let i = 0; i < 2; i++) {
      if (!ready) { say($('part-say'), i ? 'Fixing something we found…' : 'Writing your add-on…'); const d = await api({ repair: i > 0, messages }); r = { name: 'Your add-on', about: d.summary, code: d.code }; say($('part-say'), 'Building your add-on…'); }
      await new Promise((d) => setTimeout(d, 30));
      out = await build(r.code); if (out.stl || ready || i) break;
      messages = [...messages, scad(r), { role: 'user', content: 'OpenSCAD could not build that model. Errors:\n' + out.log.slice(-1500) + '\nPlease fix the code and return the complete model.' }];
    }
    if (!out.stl) throw Object.assign(new Error('build'), { code: 'build' });
    await show(out.stl); part = { ...r, stl: out.stl, messages: [...messages, scad(r)].slice(-10) }; if (part.messages[0].role !== 'user') part.messages.shift();
    $('part-result').hidden = false; $('part-name').textContent = r.name; $('part-about').textContent = r.about; say($('part-say')); return true;
  } catch (e) { trouble($('part-say'), e); } finally { lock(false); }
}
$('parts').replaceChildren(...PARTS.map(([name, about, code]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => makePart([{ role: 'user', content: name + '. ' + about }], { name, about, code }); return b; }));
$('part-ask').onsubmit = (e) => { e.preventDefault(); const t = $('part').value.trim(); if (t) makePart([{ role: 'user', content: t }]); };
$('part-change').onsubmit = async (e) => { e.preventDefault(); const t = $('part-tweak').value.trim(); if (t && part && await makePart([...part.messages, { role: 'user', content: 'Change this: ' + t }])) $('part-tweak').value = ''; };
$('stl').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([part.stl], { type: 'model/stl' }));
  a.download = part.name.toLowerCase().replace(/ +/g, '-') + '.stl'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

const tab = (which) => { for (const t of ['app', 'part']) { $('tab-' + t).setAttribute('aria-selected', t === which); $('make-' + t).hidden = t !== which; } };
$('tab-app').onclick = () => tab('app'); $('tab-part').onclick = () => tab('part'); if (location.hash === '#part') tab('part');

headers({}).then((h) => fetch(API + '/quota', { headers: h })).then((r) => r.json()).then(quota).catch(() => { /* a nicety */ });
try {
  const at = (p) => new URL(p, BASE).href;
  const [acorn, fonts, icons, net, runtime, check, , , ...codes] = await Promise.all([text(ACORN), ...['runtime/fonts.js', 'runtime/icons.js', 'runtime/net.js', 'runtime/runtime.js', 'workflow/check.js'].map((p) => text(at(p))), script(at('runtime/player.js')), script(at('workflow/generate.js')), ...EXAMPLES.map((e) => text(at(`examples/${e[0]}.js`)))]);
  sources = [acorn, fonts, icons, net, runtime, check];
  deck = new PlaydeckPlayer($('screen'), { sources: [fonts, icons, net, runtime], onEvent: events });
  starters = EXAMPLES.map(([id, name, about], i) => ({ id, name, about, code: codes[i] }));
  $('starters').replaceChildren(...starters.map(chip)); chips();
  demoApps.replaceChildren(...DEMOS.map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.append(document.createElement('i'), starters[i].name); b.setAttribute('aria-pressed', false); b.onclick = () => play(i); return b; }));
  if (still) { open(starters[0]); tell('Press play to see three apps.'); } else play(0);
  goes(); requestAnimationFrame(run);
} catch { say($('say'), 'The virtual Playdeck didn’t load. Reload the page to try again.'); }
