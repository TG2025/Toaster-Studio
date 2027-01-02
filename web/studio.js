// The Studio Toaster page on toastygear.com: idea to Playdeck app, or to a part to print.
// The theme template holds the words and the markup; this file, loaded from the same commit as the rest of the
// repository, makes it work. Claude is asked by the Toaster API (address in data-api), which counts free tries and credits ("slices" in the API).
import { connect, usesNet, websites } from './connect.js';
import { cloud } from './cloud.js';
import { store, view as chatView, history, title, current } from './chat.js';
const BASE = new URL('..', import.meta.url), root = document.querySelector('.tst'), $ = (id) => root.querySelector('#st-' + id);
const API = root.dataset.api.replace(/\/$/, ''), ACORN = 'https://cdn.jsdelivr.net/npm/acorn@8.15.0/dist/acorn.js';
// The first five were designed by hand, to show what the Playdeck can do. The rest were made by typing one line on this page.
const EXAMPLES = [
  ['markets', 'Markets', 'Four stocks and their last month. Press a key for the chart, turn the knob to go back in time. Needs a free key from Twelve Data. An example by Toasty Gear.'],
  ['insta-desk', 'Insta Desk', 'Your followers, posts and goal on Instagram. The knob walks through your posts, on the last page it sets your goal. Needs an Instagram business account and a token from Meta. An example by Toasty Gear.'],
  ['command-center', 'Command Center', 'Clock, weather, next meeting and Bitcoin on one screen. The keys open your day, the world, a focus timer and your call. The same key goes back home. Data: MET Norway, BBC, Coinbase. An example by Toasty Gear.'],
  ['newsroom', 'Newsroom', 'Your own news studio: headlines, weather, markets and a countdown to your next meeting. Press the knob to read more. Data: BBC, MET Norway, Coinbase, Frankfurter. An example by Toasty Gear.'],
  ['departures', 'Departures', 'Three cities you want to visit on an airport board. The keys show the city, its money and the days until your trip. Press the money key again for another currency. Data: MET Norway, Frankfurter. An example by Toasty Gear.'],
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

// The first five play by themselves on the display, each for at most 5 seconds. A step: [words under the Playdeck, what happens, how long to watch].
// k1 to k4 is a key, turn is one click of the knob, back one the other way, press is the knob, x600 lets time run 600 times faster for that step.
const times = (n, what, ms) => Array.from({ length: n }, () => ['', what, ms]);
const DEMOS = [
  [['Your stocks at a glance. These are example prices.', '', 1200], ['One key opens the chart.', 'k2', 1300], ['The knob goes back in time.', 'back', 90], ...times(4, 'back', 90), ['', '', 350], ['', 'k4', 1400]],
  [['Your followers, live. These are example numbers.', '', 1500], ['Every post on the knob.', 'k2', 650], ['', 'turn', 500], ['Your best one wears the crown.', 'k3', 850], ['And your goal? Reached.', 'k4', 450], ['', 'back', 850]],
  [['Your whole day on one screen. With example data.', '', 1100], ['Your meetings, the world, your call.', 'k1', 650], ['', 'k2', 700], ['', 'k4', 700], ['Focus time, and done.', 'k3', 300], ['', 'press', 60], ['', 'x2500', 620], ['', 'x1', 680]],
  [['Your own news studio. With example news.', '', 1200], ['Weather, hour by hour.', 'k2', 650], ['', 'turn', 100], ...times(2, 'turn', 100), ['', '', 200], ['The markets.', 'k3', 550], ['', 'turn', 500], ['Next meeting in 3, 2, 1…', 'k4', 60], ['', 'x7', 660], ['', 'x1', 680]],
  [['Where to next? With example weather.', '', 1500], ['See what it’s like there.', 'k2', 650], ['', 'turn', 90], ...times(4, 'turn', 90), ['', '', 200], ['What does it cost?', 'k3', 650], ['', 'turn', 500], ['Not long now.', 'k4', 850]]];

const get = (k, d) => { try { return JSON.parse(localStorage.getItem('studio-' + k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem('studio-' + k, JSON.stringify(v)); } catch { /* private window */ } };
const text = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.text(); };
const script = (u) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = no; document.head.append(s); });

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
  // One thing at a time: credits when there are any, otherwise the free tries.
  const n = signedIn && d.slices > 0 ? d.slices : 0, free = d.remaining > 0 ? d.remaining : 0;
  $('left').textContent = n ? n.toLocaleString('en') + (n === 1 ? ' credit' : ' credits') : free ? free + (free === 1 ? ' free try' : ' free tries') + ' left today' : 'No free tries left today';
}
async function api(body) {
  const r = await fetch(API + '/generate', { method: 'POST', headers: await headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({})); quota(d);
  if (!r.ok) throw Object.assign(new Error(d.error || 'upstream'), { code: d.error });
  return d;
}
let busy = false;

// ---- the virtual Playdeck ----
// chat: the one on screen, or an example, or null for a new one. now: the app on the display. They differ while the demo plays.
let deck, sources, now = null, chat = null, kind = 'app', working = null, flash = null;
const inUse = (c) => c === chat || c === now || c === working;
const chats = store({ inUse, changed: () => account.soon() });
// Signed in, the chats are kept in the shop account too.
const account = cloud({ api: API, headers, renew: () => { token = undefined; }, chats, inUse, changed: (list) => {
  chats.me = account.me; if (!list.length) return foot();
  if (chat?.own && !chats.find(chat.id)) { halt(); return fresh(); }
  if (chat && chat === now && chat !== working && $('code').textContent !== chat.code) { halt(); load(chat); }
  const shown = $('chats').classList.contains('open'); draw(); if (shown) { $('chats').classList.add('open'); $('all').setAttribute('aria-expanded', true); }
} });
// Under the list: where the apps are kept.
function foot() {
  const p = $('chats').querySelector('.fine'); if (!p) return;
  const a = document.createElement('a'); a.href = root.dataset.login; a.textContent = 'Sign in';
  if (account.state === 'saved') p.textContent = 'All your apps are saved in your account.';
  else if (account.state === 'failed') p.textContent = 'Some changes aren’t in your account yet. This page keeps trying.';
  else p.replaceChildren(chats.full ? 'This browser is full, so new apps aren’t kept. ' : 'Your apps are only saved in this browser. ', a, ' to keep them on every device.');
}
// 3D add-ons are hidden unless the page has data-print="on". Add-ons made before stay in their chats, to look at and download.
const PRINT = root.dataset.print === 'on';
const NICE = { playpause: 'Play or pause', next: 'Next', previous: 'Previous', stop: 'Stop', volumeup: 'Volume up', volumedown: 'Volume down', mute: 'Mute' };
let gone;
const wires = connect({ live: root.dataset.live, reload: (a) => { if (a.own) chats.keep(); if (a === now && deck) load(a); }, repair: (t) => mend(t), changed: () => ready() });
const events = (e) => {
  if (e.type === 'ready' && now) wires.ready(e.setup);
  if (e.type === 'net') wires.ask(e.id, e.request, (id, a) => deck.reply(id, a));
  if (e.type === 'error') {
    halt(); if (!chat || chat !== now) return;
    flash = { who: 'note', bad: true, text: 'This app stopped: ' + e.message, acts: busy ? [] : [['Repair it', () => fix('The app stopped, so it gets repaired.', `The app stops with this error: ${e.message}\nFix that and return the complete app.`)]] }; draw(true);
  }
  if (e.type === 'save' && now && !demo) { now.saved = e.text; if (now.own) chats.store(); }
  if (e.type === 'keys') {
    $('pressed').textContent = 'On your computer: ' + (NICE[e.what] || e.what.split('+').map((k) => k[0].toUpperCase() + k.slice(1)).join(' + '));
    clearTimeout(gone); gone = setTimeout(() => { $('pressed').textContent = ''; }, 2500);
  }
};
async function open(a) {
  if (a.far) {   // only in the account, because this browser was full
    try { await account.fetch(a); } catch { flash = { who: 'note', bad: true, text: `${a.name} didn’t load from your account. Check your connection and open it again.` }; if (!chat) fresh(); else draw(true); return; }
  }
  halt(); flash = null; chat = a; kind = a.kind || 'app'; a.unread = false;
  if (kind === 'part') { if (a.code) showPart(a); } else if (a.code) load(a);
  draw(true);
}
function fresh(which = PRINT ? kind : 'app') { flash = null; chat = null; kind = which; draw(true); $('idea').focus({ preventScroll: true }); }
function load(app) {
  now = app; flash = null; $('pressed').textContent = ''; $('code').textContent = app.code;
  const filled = wires.before(app); deck.load(app.code, app.saved || '', true, filled, !demo && wires.live());   // the demo shows example data: no requests for every visitor who looks
  if (app.own && !current(app)?.shot) setTimeout(() => { if (now === app) picture(app, $('screen')); }, 1600);
}
// A small picture of a version, for the list and the conversation.
function picture(c, from) {
  const b = document.createElement('canvas'), x = b.getContext('2d'), t = current(c); if (!t || t.shot) return;
  b.width = 160; b.height = 120; x.imageSmoothingQuality = 'high'; const k = Math.max(160 / from.width, 120 / from.height); x.drawImage(from, 80 - from.width * k / 2, 60 - from.height * k / 2, from.width * k, from.height * k);
  t.shot = b.toDataURL('image/webp', .8); if (c.own) chats.keep(); draw();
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
// ---- the demo: the display plays five apps, one after the other, until someone takes over ----
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let demo = null, starters = [], seen = true, reading = false, tapped;
const demoApps = $('demo-apps'), demoGo = $('demo-go'), demoSay = $('demo-say');
const tell = (s) => { demoSay.textContent = s; if (!still) demoSay.animate([{ opacity: 0 }, { opacity: 1 }], 250); };
const goes = () => { const on = !!demo && !demo.paused; demoGo.classList.toggle('on', on); demoGo.setAttribute('aria-label', on ? 'Pause the demo' : 'Play the demo'); };
const tap = (el) => { clearTimeout(tapped); root.querySelectorAll('.tap').forEach((x) => x.classList.remove('tap')); el.classList.add('tap'); tapped = setTimeout(() => el.classList.remove('tap'), 420); };
const act = (what) => {
  deck.speed = what[0] === 'x' ? +what.slice(1) : 1;
  if (what[0] === 'k') { const n = +what[1]; tap(root.querySelector(`[data-k="${n}"]`)); key(n, true); setTimeout(() => key(n, false), 160); }
  if (what === 'turn' || what === 'back' || what === 'press') { tap($('knob')); if (what === 'press') push(); else turn(what === 'back' ? -1 : 1); }
};
function play(i) {
  const steps = DEMOS[i]; starters[i].saved = '';
  demo = { i, steps, n: -1, left: 0, spent: 0, from: performance.now(), total: steps.reduce((s, x) => s + x[2], 0) };
  load(starters[i]); goes(); if (chat) draw();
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
  const on = !demo.paused && seen; deck.paused = !on && t - demo.from > 500; if (!on) return;   // half a second is enough to draw the first screen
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
['pointerdown', 'click', 'keydown', 'wheel'].forEach((t) => $('deck').addEventListener(t, (e) => { if (e.target.closest('.key,.knob') && !(t === 'keydown' && e.key === 'Tab')) halt(); }, { capture: true, passive: true }));
{
  const about = root.querySelector('.show .result');
  about.addEventListener('pointerenter', () => { reading = true; }); about.addEventListener('pointerleave', () => { reading = false; });
  ['click', 'focusin'].forEach((t) => about.addEventListener(t, halt, true));
}

// An app from the demo opens as a chat, where it can be changed, connected and uploaded.
$('use').onclick = () => { if (now) { open(now); reveal(); } };
$('restart').onclick = () => { if (now) { now.saved = ''; if (now.own) chats.keep(); halt(); load(now); draw(); } };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(now.code); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Select it and copy'; } setTimeout(() => { $('copy').textContent = 'Copy the code'; }, 1800); };

// ---- upload over USB: the Studio firmware once, then apps in a second ----
// Closed until the firmware has run on real Playdecks: data-upload="open" opens it for everyone, ?upload=test for one visit.
const UP = root.dataset.upload === 'open' || new URLSearchParams(location.search).get('upload') === 'test', box = $('up');
const usesKeys = (code) => /\bkeys\s*\.\s*(send|media)\b/.test(code);
const upStep = (which, note, bad) => {
  root.querySelectorAll('#st-up [data-up]').forEach((el) => { el.hidden = !el.dataset.up.split(' ').includes(which); });
  const n = $('up-note'); n.hidden = !note; n.textContent = note || ''; n.classList.toggle('bad', !!bad);
  $('deck').classList.toggle('sending', which === 'busy');
  const at = document.activeElement; if (at && box.contains(at) && !at.offsetParent) box.focus({ preventScroll: true });
  if (upFor && !IDLE.includes(which)) reveal();
};
// The panel is the last card in the chat, under the app and its accounts. It belongs to one version of one app (upFor).
const IDLE = ['start', 'other', 'soon'];
let usbReady, upFor = null, news = null;
const reveal = () => { if (!box.isConnected || !log.contains(box)) return; if (log.scrollHeight > log.clientHeight + 1) log.scrollTop = Math.min(box.offsetTop - 14, log.scrollHeight - log.clientHeight); const r = box.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) box.scrollIntoView({ block: r.height < innerHeight - 160 ? 'center' : 'nearest' }); };
const waits = () => usesNet(chat.code) && (!wires.live() || !!wires.missing().length || wires.wrong());
// The accounts of an app come first. Until they are there, their button is the bright one.
function ready() { if (upFor && chat && chat === now) $('choose').classList.toggle('line', waits()); }
function idle(app) {
  upFor = { app, code: app.code }; trail.dataset.up = 'none';
  talks.hidden = !usesNet(app.code); talks.textContent = 'This app gets its data over your Wi-Fi.';
  $('allow').hidden = !usesKeys(app.code); $('allow-ok').checked = false;
  box.querySelector('[data-up=other] p').textContent = 'Uploading needs a computer with Chrome or Edge. ' + (app.own ? (account.state === 'saved' ? 'Sign in there, and this app is in your chats.' : 'Your chats stay in this browser, so make your app there.') : 'Open this page there.');
  upStep(!UP ? 'soon' : 'serial' in navigator ? 'start' : 'other'); ready();
  if (UP && 'serial' in navigator) usbReady ??= script(new URL('runtime/install.js', BASE).href);
}
// Ends an upload that is going on: whoever waits for the person stops waiting, and what happened becomes a line in the chat.
function finish() {
  if (!upFor) return; const t = news; news = null; upFor = null;
  box.dispatchEvent(new Event('close')); $('deck').classList.remove('sending');
  if (t) chats.say(t.app, t.say);
}
const leave = () => { finish(); draw(true); $('choose').focus({ preventScroll: true }); };
root.querySelectorAll('#st-up [data-close]').forEach((b) => { b.onclick = leave; });
box.tabIndex = -1; box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && trail.dataset.up !== 'none') leave(); });
const talks = document.createElement('p'); talks.id = 'st-talks'; talks.className = 'fine'; $('choose').parentElement.before(talks);
// An app with live data shows what happens on the Playdeck, up to the first real answer from the internet.
const make = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const trail = make('<ul id="st-trail" data-up="none" hidden><li data-t="usb"></li><li data-t="wifi"></li><li data-t="app"></li><li data-t="data"></li></ul>');
const wifi = make(`<div data-up="wifi" hidden><p>Pick your network. Your Playdeck uses 2.4 GHz Wi-Fi. Your computer doesn’t have to be on the same one.</p><div class="nets"></div>
<form><label data-name>Name of the network<input name="net" maxlength="32" autocomplete="off" spellcheck="false"></label><label data-pw>Password<input name="pw" type="password" maxlength="64" autocomplete="off"></label><label class="see" data-pw><input name="see" type="checkbox"> Show the password</label><div class="acts"><button class="btn">Connect</button><button class="btn line" type="button" data-scan>Look again</button><button class="btn line" type="button" data-close>Close</button></div></form></div>`);
const check = make('<div data-up="check nodata" hidden><p></p><div class="acts" data-up="nodata" hidden><button class="btn" type="button" data-do="again">Try again</button><button class="btn line" type="button" data-do="wifi">Change Wi-Fi</button><button class="btn line" type="button" data-do="lighter">Make the app lighter</button><button class="btn line" type="button" data-close>Close</button></div><small></small></div>');
const live = make('<div data-up="live" hidden><p></p><div class="acts"><button class="btn" type="button" data-close>Done</button><button class="btn line" type="button" data-do="wifi">Change Wi-Fi</button></div></div>');
box.querySelector('[data-up=busy]').before(trail); $('up-note').before(wifi, check, live);
[wifi, check, live].forEach((x) => { x.querySelector('[data-close]').onclick = leave; });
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
      if (what === '@stopped') return { text: 'The app stopped: ' + (said[from].split(' ').slice(2).join(' ') || 'this app needs more memory than a Playdeck has.'), app: true, fine: last ? `For support: stopped ${last.free} ${last.least}` : '' };
      if (what !== '@data') continue;
      last = { how, free, least }; if (how === 'ok') return { ok: true, fine: `For support: ok ${free} ${least}` };
      if (how === 'offline') offline++;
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
  if (last && (last.how === 'memory' || (last.how === 'failed' && +last.least < 6000))) return { text: 'Your Playdeck is online, but this app leaves too little memory to get live data. Make the app lighter, and your data will fit.', fine, app: true };
  if (last && last.how !== 'offline') return { text: 'The website answered, but not with what this app needs. Try the app on this page first.', fine };
  const s = await usb.online(6000).catch(() => ({ state: 'failed', name: '' }));
  if (s.state !== 'ok') return { text: `Your Playdeck lost ${s.name ? quote(s.name) : 'Wi-Fi'}. Move it closer to your router, or pick another network.`, fine };
  if (last && +last.least < 16000) return { text: 'Your Playdeck is on Wi-Fi, but this app leaves too little memory to get live data. Ask for a simpler version: fewer screens, fewer things at once.', fine, app: true };
  return { text: `Your Playdeck is on ${quote(s.name)}, but the internet doesn’t answer there. Networks in offices and hotels often block devices. A hotspot on your phone usually works.`, fine };
}
// While the panel is open it shows what happened itself. The line in the chat comes when it closes.
const told = (app, t, open) => { if (!app.own) return; const say = { who: 'note', ...t }; if (open) news = { app, say }; else { chats.say(app, say); if (chat === app) draw(true); } };
$('choose').onclick = async () => {
  const app = chat, allowed = $('allow-ok').checked, net = usesNet(app.code);
  if (waits()) { upStep('start', 'First finish the steps above.'); return wires.show(); }
  if (usesKeys(app.code) && !allowed) return upStep('start', 'This app presses keys on your computer. Tick the box to allow that.', true);
  let usb, id; const closed = shut(), said = []; let open = true; closed.then(() => { open = false; });
  try {
    await usbReady;
    usb = await PlaydeckUsb.connect();
    if (usb.version !== root.dataset.firmwareVersion) { await usb.close(); usb = null; if (!open) return; return upStep('first'); }
    if (!open) return;
    trail.dataset.up = 'busy wifi check nodata live'; trail.querySelectorAll('[data-t=wifi],[data-t=data]').forEach((li) => { li.hidden = !net; });
    mark('usb', 'done', 'Playdeck found'); mark('app', net ? '' : 'now', 'Send ' + quote(app.name));
    if (net) {
      mark('wifi', 'now', 'Connecting to Wi-Fi'); mark('data', '', 'Get your live data'); $('bar').removeAttribute('value'); upStep('busy');
      await usb.menu(); const p = await wires.pass(); if (!open) return; await usb.live(wires.address, p.deck, p.line);
      const s = await usb.online(15000); if (!open) return;
      if (s.state === 'ok') mark('wifi', 'done', 'On Wi-Fi ' + quote(s.name)); else if (!(await pickWifi(usb, s))) return;
      usb.onLine = (l) => said.push(l);
    }
    mark('app', 'now', 'Sending ' + quote(app.name)); upStep('busy'); $('bar').value = 0;
    id = await usb.install({ name: app.name, code: app.code, usesKeys: usesKeys(app.code), setup: net || wires.setup().length ? wires.values() : null }, (part) => { if (open) $('bar').value = part; });
    if (!open) return told(app, { good: true, text: 'It’s on your Playdeck.' });
    mark('app', 'done', quote(app.name) + ' is on your Playdeck');
    for (;;) {
      let r = { later: true };
      if (net && wires.asks()) { mark('data', 'now', 'Getting your live data'); check.querySelector('p').textContent = 'This takes up to a minute the first time.'; check.querySelector('small').textContent = ''; upStep('check'); r = await arrived(usb, said, closed); }
      if (!open || !r) return;
      if (r.ok || r.later) {
        mark('data', r.ok ? 'done' : '', r.ok ? 'Your live data arrived' : 'It gets live data when you use it');
        told(app, { good: true, text: r.ok ? 'It’s on your Playdeck, and your live data arrived there.' : 'It’s on your Playdeck.', fine: /beta/.test(usb.version) ? r.fine : '' }, true);
        live.querySelector('[data-do=wifi]').hidden = !net; live.querySelector('p').textContent = `${app.name} is running now. Hold the knob for a second to see all your apps.`; upStep('live');
      } else {
        told(app, { bad: true, text: r.text, fine: r.fine, lighter: !!r.app }, true); mark('data', 'bad', 'No live data yet'); check.querySelector('p').textContent = r.text; check.querySelector('small').textContent = r.fine || ''; upStep('nodata');
        check.querySelector('[data-do=wifi]').hidden = !!(r.app || r.page || r.gone); check.querySelector('[data-do=lighter]').hidden = !r.app; check.querySelector('[data-do=again]').hidden = !!r.gone;
        if (r.page) closed.then(() => wires.show());
      }
      const what = await pressed(r.ok || r.later ? live : check); if (!what || !open) return;
      news = null; if (what === 'lighter') return lighter();
      if (what === 'wifi') { await usb.menu(); if (!(await pickWifi(usb))) return; }
      said.length = 0; await usb.run(id);
    }
  } catch (e) {
    if (!open) return; trail.dataset.up = 'none';
    if (e.name === 'NotFoundError') return upStep('start', 'No Playdeck picked. Is it missing from the list? Try another USB‑C cable. Some only charge.');
    upStep('start', e.name === 'InvalidStateError' || e.name === 'NetworkError' ? 'Another tab or program is using your Playdeck. Close it and try again.' : e.message || 'Something went wrong. Unplug your Playdeck, plug it back in and try again.', true);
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
  // The installer opens its own window. When that closes, the panel in the chat goes on.
  new MutationObserver((records) => records.forEach((x) => x.addedNodes.forEach((n) => { if (n.localName === 'ewt-install-dialog') n.addEventListener('closed', () => { if (upFor) upStep('again'); }, { once: true }); }))).observe(document.body, { childList: true });
  return go;
}
$('first-get').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true; upStep('first', 'Getting Studio ready…');
  try { flasher ??= await studioFirmware(); upStep('flash'); } catch { flasher = undefined; upStep('first', 'Studio didn’t download. Check your connection and try again.', true); }
  b.disabled = false;
};
$('flash').onclick = () => flasher.click();   // from the click itself, or the browser won't show its list of devices
$('retry').onclick = () => $('choose').click();
const lighter = () => send('My Playdeck runs out of memory with this app. Make it lighter: fewer screens and fewer things at once, but keep the look.');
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
const TROUBLE = {
  limit: ['You’ve used today’s free tries. Pick a plan to keep going, or come back tomorrow.', 1],
  no_slices: ['You’re out of credits. Top up with a plan to keep going.', 1],
  busy: ['Studio Toaster is very busy today. Please try again tomorrow.'],
  build: ['I tried this three times, and it kept failing its test on the virtual Playdeck. Try again, or ask for a simpler version first.'],
  no_code: ['This became too big to finish. Ask for a simpler version first, then add things one by one.']
};
const STEPS = ['Writing your app', 'Trying every key and the knob', 'Polishing the look', 'Ready on the Playdeck'];
const log = $('log'), talk = chatView({ log, list: $('list'), on: {
  open, show: (c, t) => { if (!c.own) return open(chat); c.v = t.at; c.name = t.name; c.about = t.text; c.code = t.code; c.saved = ''; if (c.own) chats.keep(); if (c.kind === 'part') showPart(c); else { halt(); load(c); } draw(); },
  again: () => again(), lighter: () => lighter(), shown: (c) => c.id === now?.id || c.kind === 'part',
  remove: (c) => { chats.remove(c); if (chat === c) fresh(); else draw(); }, get login() { return signedIn ? null : () => root.dataset.login; }
} }), { el, button } = talk;
const steps = el('ol', { className: 'steps' }), wait = el('p', { className: 'fine' }), progress = el('div', { className: 'us work' }, steps, wait);
const step = (s) => {
  const names = working?.kind === 'part' ? ['Writing your add-on', 'Building it', 'Ready'] : STEPS, i = working?.kind === 'part' ? ['writing', 'checking', 'ready'].indexOf(s === 'fixing' ? 'writing' : s) : ['writing', 'checking', 'polishing', 'ready'].indexOf(s === 'fixing' ? 'writing' : s);
  steps.replaceChildren(...names.map((t, n) => el('li', { className: n < i || s === 'ready' ? 'done' : n === i ? 'now' : '', textContent: !n && s === 'fixing' ? 'Fixing something I found' : t })));
};
const kinds = el('div', { className: 'kinds' }), starts = el('div', { className: 'chips', id: 'st-starters' });
const welcome = el('div', { className: 'us hello' }, kinds, el('h3'), el('p'), starts);
// A few examples at first, all of them after "More examples".
const FIRST = ['weather', 'next-meeting', 'egg-timer']; let more = false;
function draw(move) {
  const part = kind === 'part', c = chat, up = !!c?.code && !part && c === now && working !== c, extra = [];
  if (upFor && (!up || upFor.app !== c || upFor.code !== c.code)) finish();
  if (up && !upFor) idle(c);
  const last = c?.talk?.at(-1), at = document.activeElement, typing = log.contains(at) && (wires.box.contains(at) || box.contains(at)) ? at : null;
  if (!c) {
    kinds.hidden = !PRINT; if (PRINT) kinds.replaceChildren(...[['app', 'Playdeck app'], ['part', '3D add-on']].map(([k, t]) => { const b = button(t, () => fresh(k), ''); b.setAttribute('aria-pressed', kind === k); return b; }));
    welcome.children[1].textContent = part ? 'What should I design?' : 'What should your Playdeck do?';
    welcome.children[2].textContent = part ? 'Say what it holds or does, and its size if you know it. You print it yourself.' : 'Describe it in one sentence, or start from an example.';
    const all = part ? PARTS : starters, some = part || more ? all : all.filter((x) => FIRST.includes(x.id));
    starts.replaceChildren(...some.map((x) => button(x.name, () => open(x), '')), ...(some.length < all.length ? [button('More examples', () => { more = true; draw(); starts.children[FIRST.length]?.focus({ preventScroll: true }); }, 'more')] : [])); extra.push(welcome);
  } else {
    if (working === c) extra.push(progress);
    else if (c.own && last?.who === 'you') extra.push(talk.row(c, { who: 'note', text: 'This stopped halfway, maybe because the page was closed.', again: !part || PRINT }));
    if (flash) extra.push(talk.row(c, flash));
    if (up) { box.hidden = false; extra.push(wires.box, box); }
  }
  talk.chat(c && !c.talk ? { ...c, talk: [{ who: 'app', name: c.name, text: c.about, code: c.code }] } : c, extra, move); if (!up) { box.hidden = true; root.append(box); } typing?.focus({ preventScroll: true }); talk.list(chats.all, chat, working); foot();
  $('title').textContent = c ? c.name : 'New chat'; $('new').hidden = !c; $('all').hidden = !chats.all.length; log.parentElement.classList.toggle('new', !c); log.parentElement.firstElementChild.hidden = !c && !chats.all.length; $('chats').classList.remove('open'); $('all').setAttribute('aria-expanded', false); $('all').textContent = `Chats${chats.all.length ? ' (' + chats.all.length + ')' : ''}`;
  $('show-app').hidden = part; $('show-part').hidden = !part; $('result').hidden = !now || (!!c && c !== now); $('use').hidden = !!c; $('part-result').hidden = !part || !c || part3d !== c;
  $('ask').hidden = part && !PRINT;
  $('idea-label').textContent = c ? 'Your message' : part ? 'What should we make?' : 'What should your Playdeck do?';
  $('idea').placeholder = part ? (c ? 'Make it 10 mm taller' : 'A stand for my headphones, 20 cm tall') : c ? 'Ask for a change, or ask why' : 'A tea timer with four kinds of tea, one on each key';
  $('go').textContent = c ? 'Send' : 'Toast it'; $('go').disabled = busy; grow();
}
// ---- one message: Claude writes, checks and polishes a version, or answers ----
const QUESTION = /\?\s*$|^\s*(why|how|what|where|when|who|can you explain|does|is|are|waarom|hoe|wat|waar|wanneer|werkt|kan|pourquoi|comment|quoi|où|est-ce|warum|wie|wo|por qué|cómo|qué)\b|\bd(?=\w*n)\w{2,5}['’]?t\s+(work|connect|load|update|sync|respond)|\bnot\s+(work|connect|show|load|updat|sync)ing|werkt niet|doet het niet|marche pas|fonctionne pas|(funktioniert|geht) nicht|no funciona/i;
function own() {
  if (chat?.own) return chat;
  const from = chat, c = chats.make({ kind, name: from?.name || '', about: from?.about || '', code: from?.code || '', filled: from?.filled ? { ...from.filled } : undefined });
  if (from) { chats.say(c, { who: 'app', name: from.name, text: from.about, code: from.code }); c.v = c.talk[0].at; if (now === from) load(c); }
  return (chat = c);
}
async function send(words) {
  words = words.trim(); if (!words || busy || (kind === 'part' && !PRINT) || (kind === 'app' && !deck)) return false;
  halt(); finish(); const c = own(); c.name ||= title(words); chats.say(c, { who: 'you', text: words });
  return work(c, { words });
}
// The same words once more, after a problem.
function again() { const you = chat?.talk.findLast((t) => t.who === 'you'); if (!you || busy || (chat.kind === 'part' && !PRINT)) return; finish(); chat.talk = chat.talk.filter((t) => t !== you && !(t.who === 'note' && t.again)); chats.say(chat, { who: 'you', text: you.text }); return work(chat, { words: you.text }); }
const fix = (note, words) => { if (busy) return; finish(); const c = own(); chats.say(c, { who: 'note', text: note }); return work(c, { words, repair: true }); };
const mend = (t) => fix('The live data didn’t fit the app, so it gets repaired.', `The app works, but its live data does not. ${t.request} gives the error "${t.error}": ${t.detail}\nFix that and return the complete app.`);
async function work(c, o) {
  if (c.kind === 'app' && c.code && !o.repair) {
    const known = c === now ? wires.report() : ''; o.ask = QUESTION.test(o.words);
    o.words = `${o.words}\n\n${known ? 'What the page knows right now:\n' + known + '\n\n' : ''}If this asks for a change, return the complete app. If it is only a question, or if the cause is not in the app, answer the person in at most 280 characters and without code: what is wrong and what to do.`;
  } else if (c.kind === 'part' && c.code) o.words = 'Change this: ' + o.words;
  working = c; busy = true; flash = null; step('writing'); wait.textContent = c.kind === 'part' ? 'This takes about a minute.' : 'This takes one to two minutes.'; draw(true);
  try { await (c.kind === 'part' ? makePart(c, o) : makeApp(c, o)); return true; }
  catch (e) { const t = TROUBLE[e.code] || ['Something went wrong on our side. Please try again.']; chats.say(c, { who: 'note', bad: true, text: t[0], plans: !!t[1], again: true }); return false; }
  finally { working = null; busy = false; draw(chat === c); }
}
async function makeApp(c, o) {
  let shots;
  const ask = async (m, repairing) => {
    // A question about an app costs no try as long as there are free repairs left.
    if (!o.ask || repairing) return askApp(m, repairing);
    try { return await askApp(m, true); } catch (e) { if (e.code !== 'limit') throw e; return askApp(m, false); }
  };
  const r = await PlaydeckWorkflow.makeApp({ messages: history(c, o.words, (v) => ({ role: 'assistant', content: JSON.stringify({ name: v.name, about: v.text, code: v.code }) })), onStep: step, ask, look: o.repair ? undefined : lookAt, repair: o.repair, probe: wires.probe, check: async (code) => { const k = await PlaydeckPlayer.check(sources, code); if (k.ok && k.shots?.length) shots = k.shots; return k; } });
  if (r.refused) return chats.say(c, { who: 'us', text: r.about || 'I can’t make that one. Try another idea.' });
  step('ready'); keepVersion(c, r, shots && small(shots[0])); if (chat === c) load(c); else c.unread = true;
}
function keepVersion(c, r, shot) { Object.assign(c, { name: r.name, about: r.about, code: r.code, saved: '' }); c.v = chats.say(c, { who: 'app', name: r.name, text: r.about, code: r.code, shot }).at; chats.keep(); }
const small = (s) => { const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = 320; a.height = 240; b.width = 160; b.height = 120; a.getContext('2d').putImageData(new ImageData(s.pixels, 320, 240), 0, 0); const x = b.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, 160, 120); return b.toDataURL('image/webp', .8); };
$('ask').onsubmit = (e) => { e.preventDefault(); const t = $('idea').value; if (busy || !t.trim() || (kind === 'app' && !deck)) return; $('idea').value = ''; grow(); put('draft', ''); send(t); };
function grow() { const i = $('idea'); i.style.height = 'auto'; i.style.height = Math.min(180, i.scrollHeight) + 'px'; }
$('idea').value = get('draft', ''); $('idea').oninput = () => { grow(); if (!chat) put('draft', $('idea').value); };
$('idea').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('ask').requestSubmit(); } };
$('new').onclick = () => { halt(); fresh(); };
const shutList = () => { $('chats').classList.remove('open'); $('all').setAttribute('aria-expanded', false); };
document.addEventListener('pointerdown', (e) => { if (!$('chats').contains(e.target) && !$('all').contains(e.target)) shutList(); });
$('chats').addEventListener('keydown', (e) => { if (e.key === 'Escape') { shutList(); $('all').focus(); } });
$('all').onclick = () => { $('chats').style.top = log.parentElement.offsetTop + 'px'; $('all').setAttribute('aria-expanded', $('chats').classList.toggle('open')); };

// ---- idea to part: the API answers with OpenSCAD, this browser builds it ----
const PARTS = [
  ['pen-holder', 'Pen holder', 'A six-sided pen holder, 80 mm tall and 75 mm wide.', 'height=80; width=75; wall=2.4; floor_h=4;\ndifference(){ cylinder(h=height,d=width/cos(30),$fn=6); translate([0,0,floor_h]) cylinder(h=height,d=(width-2*wall)/cos(30),$fn=6); }'],
  ['cable-clip', 'Cable clip', 'Holds a 6 mm cable on the edge of a desk. One screw.', 'cable=6; wall=3; w=14; $fn=64;\ndifference(){ union(){ cylinder(h=w,d=cable+2*wall); translate([0,-(cable/2+wall),0]) cube([26,wall,w]); } translate([0,0,-1]) cylinder(h=w+2,d=cable); translate([-1.6,0,-1]) cube([3.2,20,w+2]); translate([18,0,w/2]) rotate([90,0,0]) cylinder(h=30,d=4.2,center=true); }']
].map(([id, name, about, code]) => ({ id, kind: 'part', name, about, code }));
let part3d = null, view = null, stl = '';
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
const scad = (v) => ({ role: 'assistant', content: `${v.text}\n\`\`\`openscad\n${v.code}\n\`\`\`` });
async function makePart(c, o) {
  let messages = history(c, o.words, scad), r, out;
  for (let i = 0; i < 2; i++) {
    step(i ? 'fixing' : 'writing'); const d = await api({ repair: i > 0, messages }); r = { name: c.code ? c.name : title(c.talk[0].text, 24), about: d.summary, code: d.code };
    step('checking'); await new Promise((d) => setTimeout(d, 30));
    out = await build(r.code); if (out.stl || i) break;
    messages = [...messages, scad({ text: r.about, code: r.code }), { role: 'user', content: 'OpenSCAD could not build that model. Errors:\n' + out.log.slice(-1500) + '\nPlease fix the code and return the complete model.' }];
  }
  if (!out.stl) throw Object.assign(new Error('build'), { code: 'build' });
  step('ready'); keepVersion(c, r); if (chat === c) await showPart(c, out.stl); else c.unread = true;
}
async function showPart(c, ready) {
  const code = c.code; part3d = null; $('stage-note').hidden = false; $('stage-note').textContent = 'Building your add-on…';
  try { const got = ready || (await build(code)).stl; if (!got) throw new Error('nothing'); if (chat !== c || c.code !== code) return; await show(got); stl = got; part3d = c; $('part-name').textContent = c.name; view.r.render(view.s, view.cam); if (c.own) picture(c, view.r.domElement); draw(); }
  catch { if (chat === c) $('stage-note').textContent = 'The 3D view didn’t load. Reload the page to try again.'; }
}
$('stl').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([stl], { type: 'model/stl' }));
  a.download = part3d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.stl'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
if (PRINT && location.hash === '#part') kind = 'part';
draw(true); grow();

account.sync(true);
headers({}).then((h) => fetch(API + '/quota', { headers: h })).then((r) => r.json()).then(quota).catch(() => { /* a nicety */ });
try {
  const at = (p) => new URL(p, BASE).href;
  const [acorn, fonts, icons, net, runtime, check, , , ...codes] = await Promise.all([text(ACORN), ...['runtime/fonts.js', 'runtime/icons.js', 'runtime/net.js', 'runtime/runtime.js', 'workflow/check.js'].map((p) => text(at(p))), script(at('runtime/player.js')), script(at('workflow/generate.js')), ...EXAMPLES.map((e) => text(at(`examples/${e[0]}.js`)))]);
  sources = [acorn, fonts, icons, net, runtime, check];
  deck = new PlaydeckPlayer($('screen'), { sources: [fonts, icons, net, runtime], onEvent: events });
  starters = EXAMPLES.map(([id, name, about], i) => ({ id, name, about, code: codes[i] }));
  demoApps.replaceChildren(...DEMOS.map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.append(document.createElement('i'), starters[i].name); b.setAttribute('aria-pressed', false); b.onclick = () => play(i); return b; }));
  if (still) { load(starters[0]); tell('Press play to see five apps.'); } else play(0);
  draw(true);
  goes(); requestAnimationFrame(run);
} catch { log.append(talk.row({}, { who: 'note', bad: true, text: 'The virtual Playdeck didn’t load. Reload the page to try again.' })); }
