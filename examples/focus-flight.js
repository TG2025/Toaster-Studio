var WORLDS = [
  { name: 'Moon', min: 10, a: '#d9dbe6', b: '#a5a9bd', glow: '#8f9bd0' }, { name: 'Mars', min: 25, a: '#ff7d4d', b: '#c04a2c', glow: '#ff5a3a' },
  { name: 'Saturn', min: 50, a: '#f4d28c', b: '#cf9f58', glow: '#ffb950' }, { name: 'Neptune', min: 90, a: '#4f8dff', b: '#2b54cf', glow: '#3f7bff' }];
var been = store.get('been', [0, 0, 0, 0]), now = store.get('last', 1), state = 'pick', left = 0, total = 1, slide = 0, t = 0, since = 0, speed = 0.15, held = false, stars = [], bits = [], spin = 0, roll = 0;
var SURE = ['white', '#ff5a3c', '#e0432a', '#ff7a55', '#ff8a2b', '#fff0a0', '#f3f5ff', '#26356e', '#7fd0ff', '#ffcf4a', '#ff6b8b', '#5cc8ff', '#7dffb0', '#070818'];
for (var i = 0; i < 44; i++) stars.push({ a: Math.random() * 6.283, d: Math.random(), v: 0.5 + Math.random() });

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function ease(v) { v = 1 - clamp(v); return 1 - v * v * v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function clock(s) { s = Math.ceil(s); var q = s % 60; return Math.floor(s / 60) + ':' + (q < 10 ? '0' : '') + q; }
function to(s) { state = s; since = 0; }
function leave() { total = left = WORLDS[now].min * 60; store.set('last', now); held = false; to('launch'); }

// Half of Saturn's rings, tilted: the back half goes behind the planet, the front half over it.
function hoop(x, y, r, from) {
  for (var k = 0; k < 2; k++) for (var i = from, px, py; i <= from + 12; i++) {
    var a = i / 12 * 3.1416, u = Math.cos(a) * r * (1.95 - k * 0.36), v = Math.sin(a) * r * (0.5 - k * 0.1), qx = x + u * 0.96 + v * 0.28, qy = y + v * 0.96 - u * 0.28;
    if (i > from) screen.line(px, py, qx, qy, k ? '#fff0c9' : '#c79c5e', Math.max(1, r * (from ? 0.08 : 0.11))); px = qx; py = qy;
  }
}
function planet(n, x, y, r) {
  var w = WORLDS[n], k, q, s;
  if (r < 2) { screen.circle(x, y, 1.5, 'white'); return; }
  if (r > 12) for (k = 3; k; k--) screen.circle(x, y, r + k * r * 0.07 + 1, screen.mix('#070818', w.glow, 0.34 - k * 0.09));
  if (n === 2) hoop(x, y, r, 12);
  screen.circle(x, y, r, w.a);
  if (r > 7) {
    if (n > 1) for (k = -2; k < 3; k++) { q = k * 0.32 * r + Math.sin(t / 2600 + k) * r * 0.02; s = Math.sqrt(r * r - q * q) - r * 0.08; screen.line(x - s, y + q, x + s, y + q, k % 2 ? w.b : screen.mix(w.a, w.b, 0.45), r * 0.11); }
    else for (k = 0; k < 9; k++) { q = spin + k * 2.4; s = Math.cos(q); if (s > 0.05) { var yy = ((k * 5 % 9) / 9 - 0.44) * 1.45, wide = Math.sqrt(1 - yy * yy), size = r * (0.07 + (k * 7 % 5) * 0.026) * (0.5 + s * 0.5); screen.circle(x + Math.sin(q) * wide * r * 0.84, y + yy * r * 0.92, size, w.b); if (!n && size > 3) screen.circle(x + Math.sin(q) * wide * r * 0.84 + size * 0.2, y + yy * r * 0.92 + size * 0.2, size * 0.68, '#bfc3d4'); } }
    // The night side: row by row, what a second circle a little up and to the left leaves over.
    var dark = screen.mix(w.b, '#080818', 0.55), d = r * 0.24;
    for (k = Math.ceil(0.5 - r); k < r && y + k < 240; k++) { s = Math.sqrt(r * r - k * k); q = r * r - (k + d) * (k + d); q = q > 0 ? Math.max(-s, Math.sqrt(q) - d) : -s; if (s - q > 1) screen.line(x + q + 0.5, y + k, x + s - 0.2, y + k, dark, 1); }
    var steps = r > 30 ? 9 : 5; for (k = 0; k < steps; k++) { q = Math.acos((k + 0.5) / steps) * 57.3; screen.arc(x, y, r - k * r * 0.34 / steps + 1, r * 0.34 / steps + 2, 135 - q, 135 + q, screen.mix(w.b, '#080818', 0.55)); }
  }
  if (n === 2) hoop(x, y, r, 0);
}
function rocket(x, y, s, fire) {
  if (fire >= 0) screen.tri(x - 6 * s, y + 15 * s, x + 6 * s, y + 15 * s, x, y + (24 + fire * 16 + Math.random() * 6) * s, '#ff8a2b'); if (fire >= 0) screen.tri(x - 3 * s, y + 15 * s, x + 3 * s, y + 15 * s, x, y + (19 + fire * 9 + Math.random() * 4) * s, '#fff0a0');
  screen.tri(x - 16 * s, y + 17 * s, x, y + 14 * s, x - 7 * s, y - 2 * s, '#ff5a3c'); screen.tri(x + 16 * s, y + 17 * s, x, y + 14 * s, x + 7 * s, y - 2 * s, '#e0432a');
  screen.box(x - 8 * s, y - 12 * s, 16 * s, 28 * s, '#f3f5ff', 7 * s); screen.tri(x - 8 * s, y - 8 * s, x + 8 * s, y - 8 * s, x, y - 26 * s, '#ff5a3c');
  screen.circle(x, y - 1 * s, 5 * s, '#26356e'); screen.circle(x - 1 * s, y - 2 * s, 3 * s, '#7fd0ff');
}

app({
  name: 'Focus flight',
  key: function (n) {
    if (state === 'fly') { if (n === 3) to('pick'); else if (n === 4) held = !held; else roll = n === 1 ? -1 : 1; return; }
    if (state === 'launch') return; if (state === 'there') { to('pick'); return; }
    if (now === n - 1) leave(); else { slide = n - 1 > now ? 1 : -1; now = n - 1; }
  },
  press: function () { if (state === 'pick') leave(); else if (state === 'fly') held = !held; else if (state === 'there') to('pick'); },
  turn: function (d) {
    if (state === 'pick') { now = (now + d + 4) % 4; slide = d > 0 ? 1 : -1; }
    else if (state === 'fly') { left = Math.max(5, left + d * 60); total = Math.max(total + d * 60, left); }
  },
  tick: function (ms) {
    var i, s, b, want = state === 'pick' ? 0.12 : state === 'launch' ? 0.3 + ease((since - 2200) / 900) * 3.2 : state === 'fly' ? held ? 0.03 : since < 1200 ? 3.4 : 0.75 : 0.06;
    t += ms; since += ms; speed += (want - speed) * Math.min(1, ms / 350); spin += ms * 0.0005; slide *= Math.exp(-ms / 130); roll *= Math.exp(-ms / 420);
    for (i = 0; i < stars.length; i++) { s = stars[i]; s.d += ms * 0.00042 * speed * s.v * (0.25 + s.d * 1.6); s.a += roll * ms * 0.004; if (s.d > 1) { s.d = 0.04 + Math.random() * 0.12; s.a = Math.random() * 6.283; } }
    if (state === 'launch' && since > 3300) to('fly');
    if (state === 'fly' && !held) { left -= ms / 1000; if (left <= 0) { left = 0; been[now]++; store.set('been', been); to('there'); for (i = 0; i < 44; i++) bits.push({ x: 20 + Math.random() * 280, y: -10 - Math.random() * 160, v: 0.05 + Math.random() * 0.07, c: ['#ffcf4a', '#ff6b8b', '#5cc8ff', '#7dffb0'][i % 4], p: Math.random() * 6 }); } }
    for (i = bits.length - 1; i >= 0; i--) { b = bits[i]; b.y += b.v * ms; b.x += Math.sin(t / 300 + b.p) * 0.6; if (state !== 'there') bits.splice(i, 1); else if (b.y > 250) { b.y = -10; b.x = 20 + Math.random() * 280; } }
  },
  draw: function () {
    var i, s, w = WORLDS[now], r, x, y, p, k, len = Math.max(0, speed - 0.4) * 34;
    screen.fade(0, 0, 320, 240, '#070818', screen.mix('#0b0d26', w.glow, 0.16));
    for (i = 0; i < SURE.length; i++) screen.box(0, 0, 1, 1, SURE[i]);   // the 256 colors at once: these get their place first
    for (i = 0; i < stars.length; i++) { s = stars[i]; r = s.d * 210; x = 160 + Math.cos(s.a) * r; y = 104 + Math.sin(s.a) * r; p = screen.mix('#141736', i % 5 ? 'white' : w.a, 0.25 + 0.25 * Math.round(clamp(s.d * 1.3) * 3)); if (len > 1) screen.line(x, y, x + Math.cos(s.a) * len * s.d, y + Math.sin(s.a) * len * s.d, p, 1 + s.d * 1.6); else screen.circle(x, y, 0.6 + s.d * 1.2, p); }
    if (state === 'pick') {
      p = spring(since / 650); x = 160 + slide * 240; planet(now, x, 88 + 3 * Math.sin(t / 900), (now === 2 ? 44 : 58) * p * (1 - Math.abs(slide) * 0.4));
      screen.text(w.name, 160 + slide * 120, 178, 40, 'white', 'middle');
      screen.text(w.min + ' min' + (been[now] ? '  -  ' + been[now] + (been[now] > 1 ? ' visits' : ' visit') : ''), 160, 208, 18, screen.mix(w.a, 'white', 0.3), 'middle');
      for (i = 0; i < 4; i++) screen.circle(136 + i * 16, 230, i === now ? 4 : 2.5, i === now ? w.a : '#4a5078');
      return;
    }
    if (state === 'launch') {
      k = 3 - Math.floor(since / 740); p = ease((since - 2220) / 1000); planet(now, 160, 60, 5);
      x = 160 + (since > 1500 ? Math.random() * 3 - 1.5 : 0); rocket(x, 168 - p * p * 260, 1.9, since > 1300 ? 1.4 : 0.2);
      if (k > 0) { s = (since % 740) / 740; screen.ring(160, 74, 34 + s * 40, screen.mix(w.a, '#0a0c20', s), 4); screen.circle(160, 74, 34, w.a); screen.text(k, 160, 74, 40, '#0a0c20', 'middle'); }
      return;
    }
    if (state === 'there') {
      p = spring(since / 900); planet(now, 160, 300 - 24 * p, 128); screen.line(160, 152, 160, 152 - 58 * p, 'white', 4);
      if (p > 0.6) for (i = 0; i < 9; i++) screen.box(162 + i * 5, 94 + Math.sin(t / 170 + i * 0.7) * 3 * i / 6, 5, 28, i % 2 ? '#ff5a3c' : '#ff7a55');
      if (p > 0.9) rocket(224, 146, 1, -1);
      screen.text('You made it', 160, 34, 40, 'white', 'middle'); screen.text(Math.round(total / 60) + ' minutes of focus', 160, 68, 18, screen.mix(w.a, 'white', 0.4), 'middle');
      for (i = 0; i < bits.length; i++) screen.box(bits[i].x, bits[i].y, 4 + 3 * Math.abs(Math.sin(t / 160 + bits[i].p)), 6, bits[i].c);
      return;
    }
    p = clamp(1 - left / total); planet(now, 160, 88, 5 + 56 * p * p + 9 * p);
    rocket(160 + Math.sin(t / 1100) * 9 + roll * 46, 146 + Math.sin(t / 700) * 3, 0.8, held ? -1 : 0.5);
    y = 226; screen.box(24, y - 2, 272, 4, '#2a2f55', 2); screen.box(24, y - 2, 272 * p, 4, w.a, 2); screen.circle(24 + 272 * p, y, 6 + Math.sin(t / 300), 'white');
    screen.text(clock(left), 160, 194, 40, held ? '#8f96bd' : 'white', 'middle');
    if (held) { screen.circle(160, 88, 30, '#0a0c20'); screen.icon('pause', 160, 88, 36, 'white'); }
  }
});
