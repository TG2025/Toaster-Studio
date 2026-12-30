var mac = store.get('mac', true), on = [true, true, false, false], ON = ['Mic on', 'Camera on', 'Hand up', 'Captions'], OFF = ['Muted', 'Camera off', 'Hand', 'Captions'];
var ICON = [['mic', 'mic-off'], ['video', 'video-off'], ['hand', 'hand'], ['chat', 'chat']], TONE = ['#3ee6a0', '#56a8ff', '#ffc93d', '#c08bff'], RED = '#ff4d5e', CARD = '#151a29', BACK = '#070a14';
var KEYS = [['cmd+d', 'ctrl+d'], ['cmd+e', 'ctrl+e'], ['ctrl+cmd+h', 'ctrl+alt+h'], ['c', 'c']];
var full = [0, 0, 0, 0], hit = [0, 0, 0, 0], bits = [], waves = [], age = 0, t = 0, volume = 0, way = 1, note = 0;

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function middle(i) { return { x: i % 2 ? 243 : 77, y: i > 1 ? 179 : 61 }; }
function burst(x, y, c, n) { for (var i = 0; i < n && bits.length < 36; i++) { var a = Math.random() * 6.28, v = 0.06 + Math.random() * 0.13; bits.push({ x: x, y: y, u: Math.cos(a) * v, v: Math.sin(a) * v - 0.05, r: 2 + Math.random() * 3, life: 1, c: i % 3 ? c : 'white' }); } }

function tile(i) {
  var p = spring(age / 450 - i * 0.2), m = middle(i), alarm = i < 2, c = alarm && !on[i] ? RED : TONE[i], lit = full[i], squash = Math.sin(hit[i] * 3.14) * 5;
  if (p < 0.05) return;
  var w = 146 * p - squash, h = 110 * p - squash, x = m.x - w / 2, y = m.y - h / 2, side = i % 2 ? 14 : -14, ix = m.x + side, iy = m.y - 12;
  screen.box(x, y, w, h, CARD, 24);
  // The color grows out of the icon until it fills the tile.
  if (lit > 0.98) screen.box(x, y, w, h, c, 24); else if (lit > 0.02) { var gw = 40 + (w - 40) * lit, gh = 40 + (h - 40) * lit; screen.box(ix + (m.x - ix) * lit - gw / 2, iy + (m.y - iy) * lit - gh / 2, gw, gh, screen.mix(CARD, c, 0.35 + 0.65 * lit), 24); }
  if (p < 0.8) return;
  var ink = lit > 0.5 ? alarm ? 'white' : '#141007' : c, jump = Math.abs(Math.sin(hit[i] * 6.28)) * 9 * hit[i];
  if (i === 0 && on[0]) for (var k = 0; k < 2; k++) { var b = (t / 1700 + k / 2) % 1; screen.ring(ix, iy, 22 + b * 20, screen.mix(c, CARD, 0.45 + b * 0.55), 2); }
  if (i === 1 && on[1]) { screen.circle(ix + 25, iy - 19, 4, Math.sin(t / 260) > -0.2 ? '#ff4d5e' : '#5c2632'); }
  if (i === 2 && on[2]) { ix += Math.sin(t / 130) * 5; iy -= Math.abs(Math.sin(t / 260)) * 5; }
  if (i === 3 && on[3]) {   // words that appear on two lines
    for (var row = 0; row < 2; row++) for (var q = 0, xx = m.x - 40; q < 4; q++) { var len = [22, 12, 26, 14, 16, 24, 10, 20][row * 4 + q], show = clamp((t / 150) % 16 - (row * 4 + q)); if (show) screen.box(xx, m.y - 24 + row * 17, len * show, 9, ink, 4); xx += len + 5; }
  } else screen.icon(ICON[i][on[i] ? 0 : 1], ix, iy - jump, 46, ink);
  screen.text(on[i] ? ON[i] : OFF[i], m.x + side * 0.7, m.y + 34, 18, lit > 0.5 ? ink : 'white', 'middle');
}

app({
  name: 'Meet controls',
  key: function (n) {
    var i = n - 1, m = middle(i); keys.send(KEYS[i][mac ? 0 : 1]);
    on[i] = !on[i]; hit[i] = 1; var c = i < 2 && !on[i] ? RED : TONE[i];
    burst(m.x, m.y - 10, c, i === 2 && on[2] ? 24 : 12);
    waves.push({ x: m.x, y: m.y, r: 30, c: c }); if (waves.length > 3) waves.shift();
  },
  turn: function (d) { keys.media(d > 0 ? 'volumeup' : 'volumedown'); way = d > 0 ? 1 : -1; volume = 1; },
  press: function () { mac = !mac; store.set('mac', mac); note = 1; waves.push({ x: 160, y: 120, r: 30, c: 'white' }); },
  tick: function (ms) {
    var i, b; t += ms; age += ms; volume = Math.max(0, volume - ms / 1100); note = Math.max(0, note - ms / 1500);
    for (i = 0; i < 4; i++) { hit[i] = Math.max(0, hit[i] - ms / 380); full[i] += (((i < 2) !== on[i] ? 1 : 0) - full[i]) * Math.min(1, ms / 85); }
    for (i = bits.length - 1; i >= 0; i--) { b = bits[i]; b.x += b.u * ms; b.y += b.v * ms; b.v += 0.00028 * ms; b.life -= ms / 750; if (b.life <= 0) bits.splice(i, 1); }
    for (i = waves.length - 1; i >= 0; i--) { waves[i].r += ms * 0.3; if (waves[i].r > 170) waves.splice(i, 1); }
  },
  draw: function () {
    var i, b, p = spring(age / 500 - 1.1), r = 36 * p + Math.sin(t / 700) * 1.2 + 4 * volume, c = time.clock();
    screen.clear(BACK);
    for (i = 0; i < 4; i++) tile(i);
    for (i = 0; i < waves.length; i++) screen.ring(waves[i].x, waves[i].y, waves[i].r, screen.mix(waves[i].c, BACK, clamp(waves[i].r / 170)), 3);
    if (p > 0.1) {
      screen.circle(160, 120, r + 7, BACK); screen.circle(160, 120, r, '#222a40'); screen.ring(160, 120, r, '#3a4666', 2);
      if (volume > 0) {
        screen.icon(way > 0 ? 'volume' : 'volume-low', 160, 120, 34 + 6 * volume, 'white');
        var a = way * (1 - volume) * 300; screen.arc(160, 120, r, 5, Math.min(0, a), Math.max(0.1, a), TONE[1], true);
      } else if (note > 0) screen.text(mac ? 'Mac' : 'Win', 160, 120, 18, 'white', 'middle');
      else if (p > 0.8) {
        if (c) screen.text(c.hour + ':' + (c.minute < 10 ? '0' : '') + c.minute, 160, 120, 18, 'white', 'middle'); else screen.icon('video', 160, 120, 30, 'white');
        screen.arc(160, 120, r, 3, t / 14 % 360, t / 14 % 360 + 70, on[0] ? TONE[0] : RED, true);
      }
    }
    for (i = 0; i < bits.length; i++) { b = bits[i]; screen.circle(b.x, b.y, b.r * b.life, b.c); }
  }
});
