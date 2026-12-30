var names = [setup.get('a', 'AAPL'), setup.get('b', 'NVDA'), setup.get('c', 'TSLA'), setup.get('d', 'MSFT')], stocks = [], problem = '';
var open = -1, last = 0, zoom = 0, reveal = 0, age = 0, t = 0, at = -1, cursor = 19, focus = 0, slide = 0;
var BACK = '#060a14', CARD = '#121a2b', SOFT = '#93a1ba', UP = '#2fe39a', DOWN = '#ff5c7a';
// Example data only: a made-up month for the preview.
var BENDS = [[196, 0.9, 4, 5.4], [168, 1.3, 6, 4.6], [262, -0.9, 9, 0.2], [472, 1.5, 7, 5.1]];
function example(i) {
  var b = BENDS[i], out = [], k;
  for (k = 0; k < 20; k++) out.unshift({ close: Math.round((b[0] + b[1] * k + b[2] * Math.sin(k * 0.7 + b[3]) + b[2] * 0.4 * Math.sin(k * 1.9)) * 100) / 100, day: (k < 12 ? k + 19 + ' Nov' : k - 11 + ' Dec') });
  return out;
}
function ask(i) {
  net.get('https://api.twelvedata.com/time_series?symbol=' + encodeURIComponent(stocks[i].name) + '&interval=1day&outputsize=20&apikey={key}', {
    every: 900, list: 'values', take: 20, pick: { close: 'close|number', day: 'datetime|date' }, sample: example(i)
  }, function (d, error) {
    var s = stocks[i], k;
    if (!d) { problem = error; s.wrong = error === 'notfound' || error === 'empty'; return; }
    problem = ''; s.line = []; s.days = []; s.wrong = false;
    for (k = d.length - 1; k >= 0; k--) if (d[k].close !== null) { s.line.push(d[k].close); s.days.push(d[k].day); }
    if (!s.line.length) { s.line = null; return; }
    s.low = Math.min.apply(null, s.line); s.high = Math.max.apply(null, s.line);
    s.now = s.line[s.line.length - 1]; s.before = s.line.length > 1 ? s.line[s.line.length - 2] : s.now;
    s.lit = 1;
  });
}
function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function ease(v) { v = 1 - clamp(v); return 1 - v * v * v; }
function money(n) { return n >= 10000 ? n.toFixed(0) : n.toFixed(2); }
function percent(s) { return (s.now / s.before - 1) * 100; }
function signed(p) { return (p >= 0 ? '+' : '') + p.toFixed(2) + '%'; }
function tint(s) { return s.line ? percent(s) >= 0 ? UP : DOWN : '#6f7d96'; }
function wait(s) { return s.wrong ? 'Not found' : problem === 'key' ? 'Check your key' : problem === 'setup' ? 'Connect me' : problem === 'busy' ? 'One moment' : problem ? 'No connection' : 'Loading'; }

// The line of one stock in a box, drawn from left to right. part: how much of it is there already.
function chart(s, x, y, w, h, part, c, thick, back) {
  var n = s.line.length - 1, span = s.high - s.low || 1, end = n * part, i, px, py, qx, qy, f;
  if (n < 1) return { x: x, y: y + h / 2 };
  span = h / span; h += y;   // from here on h is the bottom
  if (back) for (i = 0; i < w * part; i += 6) {   // the glow under the line
    f = i / w * n; var k = Math.floor(f), v = s.line[k] + ((s.line[Math.min(n, k + 1)] - s.line[k]) * (f - k)), top = h - (v - s.low) * span;
    screen.fade(x + i, top, 6, h + 14 - top, screen.mix(back, c, 0.12 + 0.3 * (h - top) / (h - y)), back);
  }
  px = x; py = h - (s.line[0] - s.low) * span;
  for (i = 1; i <= n && i - 1 < end; i++) {
    f = Math.min(1, end - i + 1); qx = x + w * (i - 1 + f) / n; qy = h - (s.line[i - 1] + (s.line[i] - s.line[i - 1]) * f - s.low) * span;
    screen.line(px, py, qx, qy, c, thick); px = qx; py = qy;
  }
  return { x: px, y: py };
}
function tile(i) {
  var s = stocks[i], p = spring(age / 420 - i * 0.22), c = tint(s), w = 142 * p, h = 102 * p, x = 12 + (i % 2) * 154 + 71 - w / 2, y = 12 + (i > 1 ? 114 : 0) + 51 - h / 2, me = focus === i ? 1 : 0;
  if (p < 0.1) return;
  screen.box(x, y, w, h, screen.mix(CARD, c, 0.04 + 0.2 * (s.lit || 0) + 0.1 * me), 20);
  if (me) screen.frame(x, y, w, h, screen.mix(CARD, c, 0.55), 20, 2);
  if (p < 0.8) return;
  screen.text(s.name, x + 14, y + 11, 18, 'white');
  if (!s.line) { screen.circle(x + 20 + (t / 6 + i * 20) % 100, y + 62, 3, c); screen.text(wait(s), x + 14, y + 74, 14, SOFT); return; }
  screen.text(signed(percent(s)), x + w - 12, y + 13, 14, c, 'right');
  var e = chart(s, x + 14, y + 40, w - 32, 22, ease(age / 1100 - 0.35 - i * 0.12), c, 2.5);
  screen.circle(e.x, e.y, 5 + 2 * Math.sin(t / 260 + i), screen.mix(CARD, c, 0.4)); screen.circle(e.x, e.y, 3, 'white');
  screen.text(money(s.now * (0.9 + 0.1 * ease(age / 900))), x + 14, y + 72, 24, 'white');
}
function detail(i) {
  var s = stocks[i], c = tint(s), z = ease(zoom), x = (12 + (i % 2) * 154) * (1 - z), y = (12 + (i > 1 ? 114 : 0)) * (1 - z), w = 142 + 178 * z, h = 102 + 138 * z, k;
  screen.box(x, y, w, h, screen.mix(CARD, BACK, z), 20 * (1 - z));
  if (z < 0.85) return;
  if (!s.line) { screen.icon(s.wrong ? 'search' : 'chart', 160, 92, 64 + 4 * Math.sin(t / 300), c); screen.text(wait(s), 160, 160, 24, 'white', 'middle'); return; }
  var n = s.line.length - 1, look = at >= 0, v = look ? s.line[Math.min(n, at)] : s.now, off = slide * 40;
  var e = chart(s, 16, 112, 288, 88, ease(reveal), c, 3.5, BACK);
  if (look) {
    var cx = 16 + 288 * cursor / Math.max(1, n), cy = 112 + 88 - (v - s.low) / (s.high - s.low || 1) * 88;
    screen.line(cx, 108, cx, 214, '#4a5874', 1.5); screen.circle(cx, cy, 9, 'white'); screen.circle(cx, cy, 5, c);
  } else {
    var beat = (t % 1500) / 1500; screen.ring(e.x, e.y, 5 + beat * 15, screen.mix(c, BACK, beat), 2); screen.circle(e.x, e.y, 6, 'white'); screen.circle(e.x, e.y, 3.5, c);
  }
  screen.text(s.name, 16 + off, 12, 24, 'white');
  for (k = 0; k < 4; k++) screen.box(262 + k * 12 - (k > i ? 0 : 6), 20, k === i ? 14 : 6, 6, k === i ? 'white' : '#3b4964', 3);
  var m = money(look ? v : s.now * (0.93 + 0.07 * ease(reveal))), size = screen.fit(m, 178, 56);
  screen.text(m, 16 + off, 66, size, 'white'); 
  return { c: c, look: look, day: s.days[Math.min(n, Math.max(0, at))], p: look ? (v / s.now - 1) * 100 : percent(s), s: s };
}

app({
  name: 'Markets',
  setup: [
    { id: 'key', type: 'key', label: 'Stock prices from Twelve Data', host: 'api.twelvedata.com', url: 'https://twelvedata.com/register', steps: ['Make a free account on twelvedata.com.', 'Open API Keys in your dashboard and copy your key.', 'Paste it here.'] },
    { id: 'a', type: 'text', label: 'First stock', start: 'AAPL' }, { id: 'b', type: 'text', label: 'Second stock', start: 'NVDA' },
    { id: 'c', type: 'text', label: 'Third stock', start: 'TSLA' }, { id: 'd', type: 'text', label: 'Fourth stock', start: 'MSFT' }
  ],
  start: function () {
    for (var i = 0; i < 4; i++) { stocks.push({ name: String(names[i]).toUpperCase().slice(0, 8), line: null, lit: 0 }); }
    for (i = 0; i < 4; i++) ask(i);
  },
  key: function (n) {
    n--; if (open === n) { this.press(); return; }
    if (open < 0) zoom = 0; else slide = 1;
    open = last = focus = n; reveal = 0; at = -1;
  },
  press: function () { if (open < 0) this.key(focus + 1); else { open = -1; age = 260; } },
  turn: function (d) {
    if (open < 0) { focus = (focus + d + 4) % 4; return; }
    var n = stocks[open].line ? stocks[open].line.length - 1 : 0;
    if (at < 0) { cursor = n; if (d > 0) return; at = n; }
    at += d; if (at > n) at = -1; else if (at < 0) at = 0;
  },
  tick: function (ms) {
    t += ms; age += ms; slide *= Math.exp(-ms / 90);
    if (open >= 0) { zoom = Math.min(1, zoom + ms / 380); if (zoom === 1) reveal = Math.min(1, reveal + ms / 1100); if (at >= 0) cursor += (at - cursor) * Math.min(1, ms / 70); }
    else zoom = Math.max(0, zoom - ms / 220);
    for (var i = 0; i < 4; i++) stocks[i].lit = Math.max(0, stocks[i].lit - ms / 900);
  },
  draw: function () {
    screen.clear(BACK);
    if (open < 0 || zoom < 1) for (var i = 0; i < 4; i++) tile(i);
    if (open < 0 && !zoom) return;
    var d = detail(last); if (!d) return;
    if (d.look) { screen.text(d.day, 304, 48, 18, 'white', 'right'); screen.text('Now ' + money(d.s.now), 304, 72, 14, SOFT, 'right'); }
    else {
      var p = spring(reveal * 2.4 - 0.5), w = 96 * p;
      if (p > 0.1) screen.box(304 - 48 - w / 2, 66 - 17 * p, w, 34 * p, screen.mix(BACK, d.c, 0.26), 17 * p);
      if (p > 0.7) screen.text(signed(d.p), 256, 66, 18, d.c, 'middle');
    }
    screen.text(d.s.days[0], 16, 220, 14, SOFT); screen.text(d.s.days[d.s.days.length - 1], 304, 220, 14, SOFT, 'right');
  }
});
