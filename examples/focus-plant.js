// Focus plant: made by typing "a plant that grows when i focus" in Studio Toaster.
var kinds = ['#ff7ab8', '#ffb03a', '#b58cff', '#ff5d5d', '#7fd4ff'];
var mins = store.get('mins', 25), kind = store.get('kind', 0);
var total = store.get('total', 0), garden = store.get('garden', []);
var state = 'idle', left = mins * 60, grow = 0.08, bud = 0, open = 0, t = 0, view = false;

function fresh() { state = 'idle'; left = mins * 60; bud = 0; open = 0; }
function toggle() {
  if (view) { view = false; return; }
  if (state === 'done') fresh();
  else state = state === 'run' ? 'pause' : 'run';
}
function clock(sec) {
  sec = Math.ceil(sec);
  var s = sec % 60;
  return Math.floor(sec / 60) + ':' + (s < 10 ? '0' : '') + s;
}
function finish() {
  state = 'done'; left = 0; view = false;
  total++; garden.push(kind);
  if (garden.length > 18) garden.shift();
  store.set('total', total); store.set('garden', garden);
}

function flower(x, y, r, color, spin) {
  var i, a;
  for (i = 0; i < 8; i++) {
    a = spin + i * Math.PI / 4;
    screen.circle(x + Math.cos(a) * r * 0.64, y + Math.sin(a) * r * 0.64, r * 0.36, i % 2 ? color : screen.mix(color, 'white', 0.25));
  }
  screen.circle(x, y, r * 0.46, '#ffd84a');
  screen.circle(x - r * 0.12, y - r * 0.12, r * 0.16, '#fff0a8');
}

function leaf(x, y, side, len) {
  var tx = x + side * len, ty = y - len * 0.45;
  var mx = x + side * len * 0.45;
  screen.tri(x, y, mx - side * len * 0.1, y - len * 0.52, tx, ty, '#7ee06f');
  screen.tri(x, y, mx + side * len * 0.15, y + len * 0.08, tx, ty, '#3fb865');
  screen.line(x, y, x + side * len * 0.75, y - len * 0.34, '#2c8f55', 1.5);
}

function stemX(f) { return 236 + Math.sin(f * 3) * 6 * grow + Math.sin(t / 900) * 4 * f * f; }

function plant() {
  var h = 14 + 98 * grow, base = 186, i, f, px = stemX(0), py = base, x, y, size;
  for (i = 1; i <= 10; i++) {
    f = i / 10; x = stemX(f); y = base - h * f;
    screen.line(px, py, x, y, '#4fc46a', 3 + 4 * grow * (1 - f * 0.5));
    px = x; py = y;
  }
  var at = [0.22, 0.42, 0.62, 0.78], from = [0.1, 0.25, 0.45, 0.65];
  for (i = 0; i < 4; i++) {
    size = Math.min(1, (grow - from[i]) * 3.5);
    if (size > 0) leaf(stemX(at[i]), base - h * at[i], i % 2 ? 1 : -1, (42 - i * 5) * size);
  }
  if (open > 0.02) {
    flower(px, py, 10 + 24 * open, kinds[kind], t / 2500);
  } else if (bud > 0.02) {
    screen.circle(px, py, 4 + 9 * bud, kinds[kind]);
    screen.tri(px - 4 - 9 * bud, py, px + 4 + 9 * bud, py, px, py + 6 + 10 * bud, '#3fb865');
  } else {
    leaf(px, py, -1, 30);
    leaf(px, py, 1, 30);
  }
}

function pot() {
  screen.box(0, 228, 320, 12, '#17263a');
  screen.box(214, 194, 44, 35, '#c95b3c');
  screen.tri(204, 194, 215, 194, 215, 229, '#c95b3c');
  screen.tri(257, 194, 268, 194, 257, 229, '#c95b3c');
  screen.box(198, 184, 76, 13, '#e8774f', 4);
  screen.box(208, 182, 56, 5, '#3a2a35', 2);
}

function drawGarden() {
  screen.fade(0, 0, 320, 240, '#0b1330', '#12372f');
  screen.text(total === 1 ? '1 bloom' : total + ' blooms', 160, 28, 24, 'white', 'middle');
  if (!garden.length) {
    screen.icon('plant', 160, 116, 88, 'mint');
    screen.text('Your first one is waiting', 160, 194, 18, 'gray', 'middle');
    return;
  }
  for (var i = 0; i < garden.length; i++) {
    var x = 35 + (i % 6) * 50, y = 72 + Math.floor(i / 6) * 62;
    var s = Math.sin(t / 700 + i) * 2;
    screen.line(x, y + 36, x + s, y, '#4fc46a', 3);
    leaf(x, y + 30, i % 2 ? 1 : -1, 16);
    flower(x + s, y, 18, kinds[garden[i]], i);
  }
}

app({
  name: 'Focus plant',
  key: function (n) {
    if (n === 1) toggle();
    else if (n === 2) view = !view;
    else if (view) view = false;
    else if (n === 3) { if (state === 'pause' || state === 'done') fresh(); else if (state === 'run') state = 'pause'; }
    else {
      if (state === 'done') fresh();
      kind = (kind + 1) % kinds.length; store.set('kind', kind);
      if (state === 'idle') { open = 1; bud = 1; }
    }
  },
  press: toggle,
  turn: function (d) {
    if (view) { view = false; return; }
    if (state === 'run' || state === 'pause') {
      left = Math.max(1, Math.min(5400, left + d * 60));
      return;
    }
    mins = Math.max(5, Math.min(90, mins + d * 5));
    store.set('mins', mins);
    fresh();
  },
  tick: function (ms) {
    t += ms;
    var p = Math.max(0, 1 - left / (mins * 60));
    if (state === 'run') {
      left -= ms / 1000;
      if (left <= 0) finish();
    }
    var ease = Math.min(1, ms / 300);
    var goal = state === 'idle' ? 0.08 : state === 'done' ? 1 : 0.08 + 0.92 * p;
    grow += (goal - grow) * ease;
    if (state === 'done') open += (1 - open) * Math.min(1, ms / 600);
    else if (state === 'idle') { open = Math.max(0, open - ms / 1200); bud = open; }
    else bud += (Math.max(0, (p - 0.7) / 0.3) - bud) * ease;
  },
  draw: function () {
    if (view) return drawGarden();
    var i, c = kinds[kind], pulse = 0.5 + 0.5 * Math.sin(t / 350);
    var top = screen.mix('#070b18', '#24508a', Math.max(0, (grow - 0.08) / 0.92));
    if (state === 'done') top = screen.mix('#14284a', c, 0.08 + 0.1 * pulse);
    screen.fade(0, 0, 320, 240, top, '#0c2a2a');
    for (i = 0; i < 14; i++) screen.circle((i * 97) % 320, (i * 53) % 74 + 8, 1, screen.mix(top, 'white', 0.3 + 0.3 * Math.sin(t / 600 + i)));
    pot();
    plant();
    if (state === 'run' || state === 'done') {
      for (i = 0; i < 6; i++) {
        var fx = 236 + Math.sin(t / 1400 + i * 2.1) * 62;
        var fy = 110 + Math.cos(t / 1100 + i * 1.3) * 62;
        screen.circle(fx, fy, 1.5 + Math.sin(t / 250 + i), '#ffe98a');
      }
    }
    if (state === 'done') {
      screen.icon('check', 92, 60, 48, 'mint');
      screen.text('Bloomed', 92, 112, 32, 'white', 'middle');
      screen.text(mins + ' minutes', 92, 146, 18, 'white', 'middle');
    } else {
      screen.text(clock(left), 92, 96, 56, 'white', 'middle');
      var word = state === 'run' ? 'Growing' : state === 'pause' ? 'Paused' : 'Press to plant';
      screen.text(word, 92, 142, 18, state === 'run' ? 'mint' : 'gray', 'middle');
    }
    screen.icon('flower', 26, 206, 22, c);
    screen.text(total, 46, 206 - 7, 18, 'white', 'left');
  }
});
