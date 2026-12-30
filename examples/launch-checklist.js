var kinds = [
  ['Email', 'mail'], ['Plan', 'list'], ['Focus', 'target'], ['Tidy up', 'folder'],
  ['Meeting', 'users'], ['Calls', 'phone'], ['Code', 'code'], ['Write', 'pencil'],
  ['Review', 'eye'], ['Water', 'water'], ['Stretch', 'yoga'], ['Walk', 'walk'],
  ['Coffee', 'coffee'], ['Lunch', 'food'], ['Calendar', 'calendar'], ['Report', 'chart']
];
var colors = ['#4cc9f0', '#ffd166', '#ff7ab8', '#7ddb6e'];
var tasks = store.get('tasks', [0, 1, 2, 3]);
var done = store.get('done', [0, 0, 0, 0]);
var day = store.get('day', 0);
var view = 'list', t = 0, age = 0, held = -1, turned = false, wait = 0, nope = 0;
var flash = [0, 0, 0, 0], fuel = 0, stars = [];
for (var i = 0; i < 40; i++) stars.push({ x: Math.random() * 320, y: Math.random() * 240, v: 0.3 + Math.random() * 0.7 });

function count() { return done[0] + done[1] + done[2] + done[3]; }
function reset() { done = [0, 0, 0, 0]; store.set('done', done); view = 'list'; wait = 0; }

function sky(dy, speed) {
  screen.fade(0, 0, 320, 240, '#050816', '#1d2257');
  for (var i = 0; i < stars.length; i++) {
    var s = stars[i], y = (s.y + dy * s.v) % 240;
    screen.line(s.x, y, s.x, y + speed * s.v, s.v > 0.7 ? 'white' : '#7f86b8', 2);
  }
}

function rocket(x, y, fire) {
  if (fire) {
    var f = fire * (0.8 + Math.random() * 0.4);
    screen.tri(x - 13, y + 44, x + 13, y + 44, x, y + 44 + f, 'orange');
    screen.tri(x - 7, y + 44, x + 7, y + 44, x, y + 44 + f * 0.6, 'yellow');
  }
  screen.tri(x - 18, y + 4, x - 36, y + 45, x - 18, y + 36, '#ff5a4f');
  screen.tri(x + 18, y + 4, x + 36, y + 45, x + 18, y + 36, '#ff5a4f');
  screen.box(x - 10, y + 34, 20, 11, 'gray', 3);
  screen.tri(x - 20, y - 26, x + 20, y - 26, x, y - 64, '#ff5a4f');
  screen.box(x - 20, y - 30, 40, 68, '#eef1fa', 7);
  screen.circle(x, y - 8, 12, '#3a4270');
  screen.circle(x, y - 8, 8, '#4cc9f0');
  screen.circle(x - 3, y - 11, 2.5, 'white');
}

function tiles() {
  screen.clear('#070b18');
  for (var i = 0; i < 4; i++) {
    var x = 12 + (i % 2) * 154, y = 12 + Math.floor(i / 2) * 114;
    var k = kinds[tasks[i]], c = colors[i];
    var back = screen.mix(done[i] ? c : 'dark', 'white', flash[i] * 0.5);
    screen.box(x, y, 142, 102, back, 20);
    screen.icon(done[i] ? 'check' : k[1], x + 71, y + 39, 44, done[i] ? 'black' : c);
    screen.text(k[0], x + 71, y + 80, screen.fit(k[0], 124, 18), done[i] ? 'black' : 'white', 'middle');
  }
}

function pad() {
  var n = count(), ready = n === 4;
  sky(0, 0);
  screen.box(0, 180, 320, 60, '#252b4a');
  screen.box(108, 176, 104, 10, '#59618c', 4);
  rocket(160, 131, ready ? 10 : 0);
    for (var i = 0; i < 4; i++) {
      var x = 79 + i * 54;
      screen.circle(x, 34, 22, done[i] ? colors[i] : '#232a52');
      screen.icon(done[i] ? 'check' : kinds[tasks[i]][1], x, 34, 24, done[i] ? 'black' : colors[i]);
    }
  var msg = ready ? 'Press to launch' : (4 - n) + ' to go';
  var shake = nope > 0 ? Math.sin(nope / 25) * 6 : 0;
  screen.text(msg, 160 + shake, 213, 24, 'white', 'middle');
}

app({
  name: 'Launch checklist',
  key: function (n) {
    if (view === 'launch') return;
    if (view !== 'list') { view = 'list'; wait = 0; held = -1; return; }
    held = n - 1; turned = false; flash[held] = 1;
  },
  keyUp: function (n) {
    if (held !== n - 1) return;
    held = -1;
    if (turned || view !== 'list') return;
    done[n - 1] = done[n - 1] ? 0 : 1;
    store.set('done', done);
    flash[n - 1] = 1;
    wait = count() === 4 ? 700 : 0;
  },
  turn: function (d) {
    if (view === 'launch') return;
    if (held >= 0) {
      turned = true;
      tasks[held] = (tasks[held] + d + kinds.length) % kinds.length;
      store.set('tasks', tasks);
    } else {
      view = view === 'list' ? 'pad' : 'list';
      wait = 0;
    }
  },
  press: function () {
    if (view === 'launch') return;
    if (view === 'orbit') reset();
    else if (count() === 4) { view = 'launch'; t = 0; }
    else { view = 'pad'; nope = 400; }
  },
  tick: function (ms) {
    var now = time.clock();
    age += ms; t += ms;
    nope = Math.max(0, nope - ms);
    for (var i = 0; i < 4; i++) flash[i] = Math.max(0, flash[i] - ms / 300);
    fuel += (count() - fuel) * Math.min(1, ms / 200);
    if (wait > 0) { wait -= ms; if (wait <= 0) view = 'pad'; }
    if (view === 'launch' && t > 5200) { view = 'orbit'; t = 0; }
    if (now && view !== 'launch') {
      var today = now.year * 500 + now.month * 32 + now.day;
      if (today !== day) {
        if (day) reset();
        day = today; store.set('day', day);
      }
    }
  },
  draw: function () {
    if (view === 'list') return tiles();
    if (view === 'pad') return pad();
    var i;
    if (view === 'launch') {
      var p = Math.max(0, (t - 2400) / 2800);
      var x = 160 + (p < 0.3 ? Math.sin(t / 18) * 2 : 0);
      var y = 131 - p * p * 320;
      sky(p * p * 600, p * 40);
      var g = 180 + p * p * 500;
      if (g < 240) {
        screen.box(0, g, 320, 60, '#252b4a');
        screen.box(108, g - 4, 104, 10, '#59618c', 4);
      }
      rocket(x, y, p ? 55 : t / 100);
      for (i = 0; i < 9 && g < 260; i++) {
        var spread = Math.min(1, t / 2800);
        screen.circle(160 + (i - 4) * 30 * spread, g + Math.sin(t / 150 + i) * 4, (12 + (i % 3) * 6) * spread, '#c9cde0');
      }
      if (t < 2400) screen.text(3 - Math.floor(t / 800), 58, 100, 96, 'white', 'middle');
      return;
    }
    sky(age / 100, 0);
    var a = age / 900, ox = 160 + Math.cos(a) * 112, oy = 92 + Math.sin(a) * 30;
    if (Math.sin(a) < 0) screen.icon('rocket', ox, oy, 34, 'white');
    screen.circle(160, 92, 54, '#3b82f6');
    screen.circle(140, 74, 17, '#5fd08a');
    screen.circle(178, 108, 22, '#5fd08a');
    screen.circle(183, 68, 8, '#5fd08a');
    if (Math.sin(a) >= 0) screen.icon('rocket', ox, oy, 34, 'white');
    screen.text('Liftoff', 160, 182, 40, 'white', 'middle');
    screen.text('Have a great day', 160, 218, 18, 'yellow', 'middle');
  }
});
