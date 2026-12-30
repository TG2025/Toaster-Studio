// Planet guard: made by typing "a space game with the knob" in Studio Toaster.
var best = store.get('best', 0);
var state = 'ready', aim = 0, ang = 0, rocks = [], bits = [], stars = [];
var score = 0, lives = 3, charge = 0, wait = 0, last = 0, clock = 0;
var hurt = 0, wave = 0, flash = 0, record = false;
var BG = '#0a0d28';
for (var i = 0; i < 50; i++) stars.push({ x: Math.random() * 320, y: Math.random() * 240, p: Math.random() * 6 });

function diff(a, b) { return ((a - b) % 360 + 540) % 360 - 180; }
function px(a, d) { return 160 + Math.sin(a * Math.PI / 180) * d; }
function py(a, d) { return 120 - Math.cos(a * Math.PI / 180) * d; }

function begin() {
  state = 'play'; rocks = []; bits = []; score = 0; lives = 3; charge = 0;
  wait = 500; last = ang; record = false;
}

function burst(x, y, c) {
  for (var i = 0; i < 9; i++) {
    bits.push({ x: x, y: y, vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18, life: 1, c: c });
  }
}

function spawn() {
  last += (Math.random() - 0.5) * (score < 6 ? 160 : 260);
  rocks.push({ a: last, d: 180, r: 6 + Math.random() * 4, v: 0.052 + Math.min(0.045, score * 0.0011), past: false });
}

function shock() {
  for (var i = 0; i < rocks.length; i++) {
    burst(px(rocks[i].a, rocks[i].d), py(rocks[i].a, rocks[i].d), '#ffd166');
    score++;
  }
  rocks = []; charge = 0; wave = 1; wait = 900;
}

function shieldArc(mid, r, th, c) {
  var from = ((mid - 32) % 360 + 360) % 360, to = from + 64;
  if (to <= 360) screen.arc(160, 120, r, th, from, to, c, true);
  else {
    screen.arc(160, 120, r, th, from, 360, c, true);
    screen.arc(160, 120, r, th, 0, to - 360, c, true);
  }
}

app({
  name: 'Planet guard',
  turn: function (d) { aim += d * 20; },
  key: function (n) {
    if (state === 'over' && flash <= 0) { begin(); return; }
    if (state === 'ready') begin();
    aim += diff([315, 45, 225, 135][n - 1], aim);
  },
  press: function () {
    if (state === 'ready' || (state === 'over' && flash <= 0)) begin();
    else if (state === 'play' && charge >= 8) shock();
  },
  tick: function (ms) {
    var i, r, b;
    clock += ms;
    ang += (aim - ang) * Math.min(1, ms / 55);
    hurt = Math.max(0, hurt - ms / 400);
    wave = Math.max(0, wave - ms / 600);
    flash = Math.max(0, flash - ms / 800);
    for (i = bits.length - 1; i >= 0; i--) {
      b = bits[i]; b.x += b.vx * ms; b.y += b.vy * ms; b.life -= ms / 450;
      if (b.life <= 0) bits.splice(i, 1);
    }
    if (state !== 'play') return;
    wait -= ms;
    if (wait <= 0) { spawn(); wait = Math.max(620, 1500 - score * 25); }
    for (i = rocks.length - 1; i >= 0; i--) {
      r = rocks[i]; r.d -= r.v * ms;
      if (!r.past && r.d - r.r <= 56) {
        if (Math.abs(diff(r.a, ang)) <= 32 + r.r) {
          burst(px(r.a, 56), py(r.a, 56), '#5ff5d0');
          rocks.splice(i, 1); score++; charge = Math.min(8, charge + 1);
          continue;
        }
        r.past = true;
      }
      if (r.d - r.r <= 30) {
        burst(px(r.a, 32), py(r.a, 32), '#ff7a45');
        rocks.splice(i, 1); lives--; hurt = 1;
        if (lives <= 0) {
          state = 'over'; flash = 1; rocks = [];
          if (score > best) { best = score; record = true; store.set('best', best); }
          return;
        }
      }
    }
  },
  draw: function () {
    var i, j, r, b, x, y;
    screen.clear(screen.mix(BG, '#7a1830', hurt * 0.7));
    for (i = 0; i < stars.length; i++) {
      b = stars[i];
      screen.circle(b.x, b.y, 1, screen.mix(BG, 'white', 0.35 + 0.3 * Math.sin(clock / 600 + b.p)));
    }

    var shake = Math.sin(clock / 18) * hurt * 4;
    screen.circle(160 + shake, 120, 37, screen.mix(BG, '#4d8dff', 0.25));
    screen.circle(160 + shake, 120, 30, '#2450b8');
    screen.circle(156 + shake, 116, 25, '#3b74e8');
    screen.circle(148 + shake, 111, 9, '#55c878');
    screen.circle(155 + shake, 117, 7, '#55c878');
    screen.circle(170 + shake, 130, 8, '#3fae68');
    screen.circle(174 + shake, 109, 4, '#55c878');
    screen.circle(147 + shake, 105, 4, '#9fc4ff');

    screen.ring(160, 120, 56, screen.mix(BG, '#5ff5d0', 0.18), 2);
    shieldArc(ang, 59, 11, screen.mix(BG, '#5ff5d0', 0.35));
    shieldArc(ang, 57, 7, '#5ff5d0');

    for (i = 0; i < rocks.length; i++) {
      r = rocks[i];
      for (j = 3; j > 0; j--) {
        screen.circle(px(r.a, r.d + j * 9), py(r.a, r.d + j * 9), r.r * (1 - j * 0.2), screen.mix(BG, '#ff7a45', 0.75 - j * 0.18));
      }
      x = px(r.a, r.d); y = py(r.a, r.d);
      screen.circle(x, y, r.r, '#d99a6c');
      screen.circle(x + r.r * 0.25, y + r.r * 0.2, r.r * 0.35, '#8c5a3c');
    }
    for (i = 0; i < bits.length; i++) {
      b = bits[i];
      screen.circle(b.x, b.y, 1 + b.life * 2, screen.mix(BG, b.c, b.life));
    }
    if (wave > 0) screen.ring(160, 120, 40 + (1 - wave) * 170, screen.mix(BG, '#ffd166', wave), 4 + wave * 10);

    if (state === 'ready') {
      screen.text('Planet guard', 160, 30, 32, 'white', 'middle');
      screen.text('Press the knob to start', 160, 214, 18, 'gray', 'middle');
      return;
    }
    if (state === 'over') {
      screen.box(60, 46, 200, 148, 'dark', 22);
      screen.icon(record ? 'trophy' : 'planet', 160, 76, 34, record ? 'yellow' : '#5ff5d0');
      screen.text(score, 160, 128, 56, 'white', 'middle');
      screen.text(record ? 'New best' : 'Best ' + best, 160, 172, 18, record ? 'yellow' : 'gray', 'middle');
      return;
    }
    for (i = 0; i < 3; i++) screen.icon('heart', 22 + i * 24, 24, 20, i < lives ? '#ff5c7a' : 'dim');
    screen.text(score, 308, 12, 32, 'white', 'right');
    var ready = charge >= 8;
    var glow = ready ? screen.mix('#ffd166', 'white', 0.5 + 0.5 * Math.sin(clock / 130)) : '#ffd166';
    screen.icon('lightning', 22, 216, 22, ready ? glow : 'gray');
    screen.box(38, 212, 64, 8, screen.mix(BG, '#ffd166', 0.22), 4);
    if (charge > 0) screen.box(38, 212, charge * 8, 8, glow, 4);
  }
});
