// Glow clock: made by typing "desk clock that looks cool" in Studio Toaster.
var face = store.get('face', 0), tint = store.get('tint', 0), h12 = store.get('h12', false);
var accents = [['#3ee6ff', '#b06bff'], ['#ffd166', '#ff5d8f'], ['#7dffb0', '#2fb8ff'], ['#ff9f45', '#ff4d4d'], ['#ffffff', '#8fa3c8']];
var digits = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111'];
var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var glow = [], stars = [], lastSec = -1, frac = 0, t = 0;
for (var i = 0; i < 60; i++) glow.push(0);
for (var j = 0; j < 40; j++) stars.push({ x: Math.random() * 320, y: Math.random() * 180, p: Math.random() * 6 });

function two(n) { return (n < 10 ? '0' : '') + n; }
function hourShown(h) { return h12 ? (h % 12 || 12) : h; }
function timeText(c) { return (h12 ? hourShown(c.hour) : two(c.hour)) + ':' + two(c.minute); }
function dateText(c) {
  var s = days[c.weekday] + ' ' + c.day + ' ' + months[c.month - 1];
  return h12 ? s + (c.hour < 12 ? '  AM' : '  PM') : s;
}
function setFace(f) { face = (f + 3) % 3; store.set('face', face); }

function dots(c) {
  var a = accents[tint], h = hourShown(c.hour);
  var nums = [Math.floor(h / 10), h % 10, Math.floor(c.minute / 10), c.minute % 10];
  var xs = [36, 98, 186, 248];
  screen.fade(0, 0, 320, 240, '#0a1024', '#03040a');
  for (var d = 0; d < 4; d++) {
    var col = screen.mix(a[0], a[1], d / 3);
    for (var k = 0; k < 15; k++) {
      var x = xs[d] + (k % 3) * 18, y = 56 + Math.floor(k / 3) * 18, v = glow[d * 15 + k];
      if (v > 0.05) screen.circle(x, y, 9.5, screen.mix('#070a18', col, 0.25 * v));
      screen.circle(x, y, 5 + 2.5 * v, screen.mix('#151b30', col, v));
    }
  }
  var blink = 0.35 + 0.65 * Math.abs(Math.cos((c.second + frac) * Math.PI));
  var mid = screen.mix(a[0], a[1], 0.5);
  screen.circle(160, 74, 6, screen.mix('#151b30', mid, blink));
  screen.circle(160, 110, 6, screen.mix('#151b30', mid, blink));
  screen.text(dateText(c), 160, 170, 24, 'white', 'middle');
  screen.box(36, 208, 248, 6, screen.mix('black', mid, 0.22), 3);
  var w = Math.max(6, 248 * (c.second + frac) / 60);
  screen.box(36, 208, w, 6, mid, 3);
  screen.circle(36 + w - 3, 211, 6, 'white');
}

function orbit(c) {
  var a = accents[tint], s = c.second + frac;
  var min = (c.minute + s / 60) * 6, hr = (c.hour % 12 + c.minute / 60) * 30;
  screen.clear('#050713');
  for (var i = 0; i < stars.length; i++)
    screen.box(stars[i].x, stars[i].y * 1.33, 2, 2, screen.mix('#050713', '#8890c0', 0.5 + 0.5 * Math.sin(t / 700 + stars[i].p)));
  screen.ring(160, 120, 110, screen.mix('black', a[0], 0.22), 8);
  screen.arc(160, 120, 110, 8, 0, Math.max(1, min), a[0], true);
  screen.ring(160, 120, 94, screen.mix('black', a[1], 0.22), 8);
  screen.arc(160, 120, 94, 8, 0, Math.max(1, hr), a[1], true);
  for (var n = 8; n >= 0; n--) {
    var q = (s - n * 0.35) * Math.PI / 30;
    screen.circle(160 + Math.sin(q) * 106, 120 - Math.cos(q) * 106, 8 - n * 0.7, screen.mix('white', '#050713', n / 10));
  }
  screen.text(timeText(c), 160, 110, 56, 'white', 'middle');
  screen.text(c.day + ' ' + months[c.month - 1], 160, 156, 18, 'gray', 'middle');
  if (h12) screen.text(c.hour < 12 ? 'AM' : 'PM', 160, 68, 14, a[0], 'middle');
}

function horizon(c) {
  var h = c.hour + c.minute / 60, day = h >= 6 && h < 18;
  var sky = ['#050a24', '#242e68'];
  if (h >= 5 && h < 8) sky = ['#29286a', '#f58a68'];
  else if (h >= 8 && h < 17) sky = ['#155ab5', '#72bfee'];
  else if (h >= 17 && h < 20) sky = ['#291655', '#f56a62'];
  screen.fade(0, 0, 320, 240, sky[0], sky[1]);
  if (h < 6 || h >= 19)
    for (var i = 0; i < stars.length; i++)
      screen.circle(stars[i].x, stars[i].y, 1 + 0.6 * Math.sin(t / 500 + stars[i].p), '#dfe6ff');
  var p = ((h + 18) % 24 % 12) / 12, x = 30 + 260 * p, y = 206 - Math.sin(p * Math.PI) * 66;
  screen.circle(x, y, 28, screen.mix(sky[1], day ? '#ffe27a' : '#cfd8ff', 0.25));
  screen.circle(x, y, 18, day ? '#ffe27a' : '#eef1ff');
  if (!day) screen.circle(x + 8, y - 6, 15, screen.mix(sky[0], sky[1], y / 240));
  for (var k = 0; k < 3; k++) {
    var cx = (t / (90 + k * 40) + k * 137) % 420 - 50, cy = 132 + k * 17;
    var cloud = screen.mix(sky[1], 'white', day ? 0.45 : 0.12);
    screen.box(cx, cy, 46, 10, cloud, 5);
    screen.circle(cx + 18, cy + 1, 9, cloud);
  }
  var far = screen.mix(sky[1], '#0b1030', 0.55), near = screen.mix(sky[1], '#060918', 0.85);
  screen.tri(-40, 240, 70, 164, 180, 240, far);
  screen.tri(120, 240, 244, 154, 370, 240, far);
  screen.tri(40, 240, 158, 186, 290, 240, near);
  screen.tri(-60, 240, 20, 192, 110, 240, near);
  screen.tri(220, 240, 310, 188, 390, 240, near);
  screen.text(timeText(c), 160, 56, 72, 'white', 'middle');
  screen.text(dateText(c), 160, 104, 18, 'white', 'middle');
}

app({
  name: 'Glow clock',
  turn: function (d) { setFace(face + d); },
  press: function () { h12 = !h12; store.set('h12', h12); },
  key: function (n) {
    if (n < 4) setFace(n - 1);
    else {
      tint = (tint + 1) % accents.length; store.set('tint', tint);
      if (face === 2) setFace(0);
    }
  },
  tick: function (ms) {
    t += ms;
    var c = time.clock();
    if (!c) return;
    if (c.second !== lastSec) { lastSec = c.second; frac = 0; }
    else frac = Math.min(0.999, frac + ms / 1000);
    var h = hourShown(c.hour);
    var nums = [Math.floor(h / 10), h % 10, Math.floor(c.minute / 10), c.minute % 10];
    for (var i = 0; i < 60; i++) {
      var d = Math.floor(i / 15);
      var on = digits[nums[d]].charAt(i % 15) === '1' && !(h12 && d === 0 && nums[0] === 0) ? 1 : 0;
      glow[i] += (on - glow[i]) * Math.min(1, ms / 180);
    }
  },
  draw: function () {
    var c = time.clock();
    if (!c) {
      screen.clear('#070b18');
      screen.icon('clock', 160, 96, 64, accents[tint][0]);
      screen.text('Waiting for the time', 160, 168, 18, 'gray', 'middle');
      return;
    }
    if (face === 0) dots(c);
    else if (face === 1) orbit(c);
    else horizon(c);
  }
});
