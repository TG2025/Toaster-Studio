var GOAL = 10, done = store.get('done', 0), today = store.get('day', 0), fly = null, next = 0, bits = [], hit = [0, 0, 0, 0], party = 0, t = 0, age = 0, shown = 0, slide = 0, star = false, word = '', wordFor = 0, tone = 0, opened = 0, know = false;
var ICON = ['folder', 'clock', 'send', 'star'], COLOR = ['#35e0a1', '#8f8bff', '#4cb5ff', '#ffc83a'], WORD = ['Archived', 'Snoozed', 'Reply', 'Starred'], PAPER = ['#fff4e4', '#e6f0ff', '#ffe8ef', '#e6fbf0'], FLAP = ['#ffd9ac', '#bcd4fb', '#ffc0d1', '#b4ecd0'], SEAL = ['#ff7a3d', '#3f7df0', '#f0467c', '#17b877'];

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function corner(i) { return { x: i % 2 ? 284 : 36, y: i > 1 ? 204 : 36 }; }
function say(s) { word = s; wordFor = 1; }
function burst(x, y, c, n, fast) { for (var i = 0; i < n && bits.length < 48; i++) { var a = Math.random() * 6.28, v = (0.04 + Math.random() * 0.14) * (fast || 1); bits.push({ x: x, y: y, u: Math.cos(a) * v, v: Math.sin(a) * v - 0.04, r: 2 + Math.random() * 3, life: 1, c: i % 4 ? c === 'all' ? COLOR[i % 4] : c : 'white' }); } }
function count() { var c = time.clock(), d = c ? c.year * 400 + c.month * 32 + c.day : 0; if (c && d !== today) { today = d; done = 0; store.set('day', today); store.set('done', 0); } }

// A letter with its middle at x, y. s is its size, lift opens the flap.
function letter(x, y, s, n, lift) {
  var w = 104 * s, h = 70 * s, l = x - w / 2, u = y - h / 2, p = PAPER[n], f = FLAP[n];
  if (s < 0.12) { screen.circle(x, y, 4, p); return; }
  screen.box(l + 2, u + 5 * s, w, h, '#070914', 10 * s);
  if (lift > 0.05) { screen.tri(l + 4 * s, u + 5 * s, l + w - 4 * s, u + 5 * s, x, u - 34 * s * lift, f); screen.box(l + 12 * s, u - 20 * s * lift, w - 24 * s, h * 0.7, 'white', 5 * s); screen.box(l + 22 * s, u - 10 * s * lift, w * 0.45, 4 * s, '#b9c2d6', 2); screen.box(l + 22 * s, u - 1 * s * lift, w * 0.3, 4 * s, '#b9c2d6', 2); }
  screen.box(l, u + (lift > 0.05 ? 14 * s : 0), w, h - (lift > 0.05 ? 14 * s : 0), p, 10 * s);
  screen.line(l + 8 * s, u + h - 8 * s, x - 12 * s, u + h * 0.52, f, 3 * s); screen.line(l + w - 8 * s, u + h - 8 * s, x + 12 * s, u + h * 0.52, f, 3 * s);
  if (lift <= 0.05) { screen.tri(l + 5 * s, u + 4 * s, l + w - 5 * s, u + 4 * s, x, u + h * 0.6, f); screen.circle(x, u + h * 0.52, 10 * s, SEAL[n]); if (s > 0.6) screen.icon('heart', x, u + h * 0.52, 12 * s, 'white'); }
}

app({
  name: 'Inbox flow',
  start: function () { count(); shown = done; },
  key: function (n) {
    var i = n - 1; count(); keys.send(['e', 'b', 'r', 's'][i]); hit[i] = 1; tone = i; say(WORD[i]);
    if (i === 3) { star = !star; if (star) burst(204, 78, COLOR[3], 14); else say('No star'); return; }
    if (i === 2) { opened = 1; burst(160, 90, COLOR[2], 8); return; }
    fly = { x: 160, y: 98, k: 0, to: i, n: next }; next = (next + 1) % 4; age = 0; star = false; opened = 0;
    done++; store.set('done', done); if (done === GOAL) party = 1;
  },
  turn: function (d) { keys.send(d > 0 ? 'j' : 'k'); next = (next + d + 4) % 4; slide = d > 0 ? 1 : -1; star = false; opened = 0; },
  press: function () { keys.send('o'); opened = opened ? 0 : 1; tone = 2; say(opened ? 'Open' : 'Next one'); },
  tick: function (ms) {
    var i, b; t += ms; age += ms; shown += (done - shown) * Math.min(1, ms / 220); slide *= Math.exp(-ms / 80); wordFor = Math.max(0, wordFor - ms / 1100);
    for (i = 0; i < 4; i++) hit[i] = Math.max(0, hit[i] - ms / 500);
    if (fly) { fly.k += ms / 430; if (fly.k >= 1) { b = corner(fly.to); burst(b.x, b.y, COLOR[fly.to], 14); hit[fly.to] = 1; fly = null; if (party === 1) party = 5200; } }
    if (party > 1) { party = Math.max(0, party - ms); if (party > 900 && Math.random() < ms / 260) burst(40 + Math.random() * 240, 40 + Math.random() * 90, 'all', 12, 1.2); }
    for (i = bits.length - 1; i >= 0; i--) { b = bits[i]; b.x += b.u * ms; b.y += b.v * ms; b.v += 0.00022 * ms; b.life -= ms / 800; if (b.life <= 0) bits.splice(i, 1); }
  },
  draw: function () {
    var i, c, p, h, b;
    screen.fade(0, 0, 320, 240, '#1a1f46', '#080a18');
    if (party > 1) {
      p = spring((5200 - party) / 600);
      for (i = 0; i < 3; i++) screen.ring(160, 98, 58 * p + 14 + i * 16 + 5 * Math.sin(t / 240 + i), screen.mix('#141836', COLOR[0], 0.5 - i * 0.15), 3);
      screen.circle(160, 98, 58 * p, COLOR[0]); if (p > 0.3) screen.icon('trophy', 160, 98, 66 * p, '#0b2a20');
      screen.text(done + ' emails done', 160, 200, 32, 'white', 'middle');
    } else {
      h = clamp(shown / GOAL); c = done >= GOAL ? COLOR[0] : '#ff8a4a';
      screen.ring(160, 120, 98, '#262c57', 9); screen.arc(160, 120, 98, 9, 0, Math.max(0.5, 360 * h), c, true);
      var a = 6.283 * h; screen.circle(160 + 94 * Math.sin(a), 120 - 94 * Math.cos(a), 8 + 1.5 * Math.sin(t / 250), 'white');
      p = spring(age / 480 - 0.25); b = Math.sin(t / 620) * 3;
      letter(160 + slide * 90, 98 + b + (1 - p) * 30, 0.72 + 0.28 * p - Math.abs(slide) * 0.35, next, opened);
      if (star) screen.icon('star', 212, 66 + b, 34 + 4 * Math.sin(t / 200) + hit[3] * 16, COLOR[3]);
      if (wordFor > 0) screen.text(word, 160, 172, 24, screen.mix(COLOR[tone], 'white', 0.25), 'middle');
      else { var m = String(Math.round(shown)), w = screen.width(m, 40); screen.text(m, 160 - 26, 172, 40, 'white', 'middle'); screen.text('done', 160 - 20 + w / 2, 168, 18, '#a7aed6'); }
      for (i = 0; i < 4; i++) {
        c = corner(i); p = 1 + 0.32 * Math.sin(hit[i] * 3.14);
        screen.circle(c.x, c.y, 27 * p, screen.mix('#1b2047', COLOR[i], 0.12 + 0.88 * Math.min(1, hit[i] * 1.5)));
        screen.icon(ICON[i], c.x, c.y, 28 * p, hit[i] > 0.4 ? '#0b0e22' : COLOR[i]);
      }
      if (fly) { c = corner(fly.to); h = fly.k * fly.k; letter(fly.x + (c.x - fly.x) * h, fly.y + (c.y - fly.y) * h - Math.sin(fly.k * 3.14) * 34, 1 - 0.8 * h, fly.n, 0); }
    }
    for (i = 0; i < bits.length; i++) { b = bits[i]; screen.circle(b.x, b.y, b.r * b.life, b.c); }
  }
});
