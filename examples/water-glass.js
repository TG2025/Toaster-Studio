// Water glass: made by typing "keep track of how much water i drink" in Studio Toaster.
var BLUE = '#3fb8ff', BG = '#06121f';
var goal = store.get('goal', 8);
var log = store.get('log', [[0, 0, 0]]);
var view = 'home', shown = 0, t = 0, idle = 0, party = 0;
var lit = [0, 0, 0, 0], hop = 0;
var names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function save() { store.set('log', log); }
function today() { return log[log.length - 1]; }

function newDay() {
  var c = time.clock();
  if (!c) return;
  var k = c.year * 10000 + c.month * 100 + c.day, d = today();
  if (d[0] === k) return;
  if (d[0] === 0) { d[0] = k; d[1] = c.weekday; }
  else {
    log.push([k, c.weekday, 0]);
    if (log.length > 7) log.shift();
    shown = 0;
  }
  save();
}

function add(a) {
  newDay();
  var d = today(), before = d[2];
  d[2] = Math.max(0, Math.min(30, d[2] + a));
  if (d[2] === before) return;
  hop = 1;
  if (before < goal && d[2] >= goal) party = 2800;
  save();
}

function water(frac) {
  screen.tri(18, 20, 33, 20, 32, 216, '#0e2136');
  screen.tri(127, 20, 142, 20, 128, 216, '#0e2136');
  screen.box(31, 20, 98, 196, '#0e2136');
  if (frac > 0.005) {
    var level = 216 - 180 * frac, amp = 3 + hop * 5;
    for (var x = 20; x < 140; x += 2) {
      var m = x + 1;
      var bottom = m < 32 ? 20 + (m - 18) * 14 : m > 128 ? 20 + (142 - m) * 14 : 216;
      var top = level + Math.sin(x / 17 + t / 320) * amp;
      if (bottom > top) {
        screen.box(x, top, 2, bottom - top, '#1b7fd1');
        screen.box(x, top, 2, Math.min(8, bottom - top), BLUE);
      }
    }
    for (var i = 0; i < 5; i++) {
      var y = 210 - ((t / (18 + i * 4) + i * 47) % 190);
      if (y > level + 14) screen.circle(48 + i * 16, y, 2 + i % 3, '#8fd6ff');
    }
  }
  screen.line(18, 20, 32, 216, '#cfeaff', 5);
  screen.line(32, 216, 128, 216, '#cfeaff', 5);
  screen.line(128, 216, 142, 20, '#cfeaff', 5);
}

function button(i, label, icon) {
  var x = 162 + (i % 2) * 76, y = 122 + Math.floor(i / 2) * 58;
  var c = screen.mix('#12263d', BLUE, lit[i]);
  var ink = lit[i] > 0.5 ? 'black' : BLUE;
  screen.box(x, y, 70, 50, c, 18);
  if (icon) screen.icon(icon, x + 35, y + 25, 26, ink);
  else screen.text(label, x + 35, y + 25, 24, ink, 'middle');
}

function history() {
  var i, max = goal;
  for (i = 0; i < log.length; i++) max = Math.max(max, log[i][2]);
  var line = 196 - 150 * goal / max;
  for (i = 0; i < 7; i++) screen.box(20 + i * 42, 46, 28, 150, '#0e2136', 8);
  for (i = 12; i < 308; i += 12) screen.box(i, line, 6, 2, 'gray');
  var last = today();
  for (i = 0; i < 7; i++) {
    var d = log[log.length - 7 + i], x = 20 + i * 42;
    if (d) {
      var h = 150 * d[2] / max;
      if (d[2] > 0) screen.box(x, 196 - h, 28, h, d[2] >= goal ? 'mint' : BLUE, 8);
      screen.text(d[2], x + 14, 26, 18, i === 6 ? 'white' : 'gray', 'middle');
    }
    var label = last[0] ? names[(last[1] + i + 1) % 7] : (i === 6 ? 'Now' : '');
    screen.text(label, x + 14, 216, 14, i === 6 ? 'white' : 'gray', 'middle');
  }
}

app({
  name: 'Water glass',
  start: function () {
    newDay();
  },
  key: function (n) {
    party = 0;
    idle = 0;
    if (view === 'week') { view = 'home'; return; }
    view = 'home';
    lit[n - 1] = 1;
    if (n === 1) add(1);
    else if (n === 2) add(2);
    else if (n === 3) add(-1);
    else view = 'week';
  },
  turn: function (d) {
    party = 0;
    idle = 0;
    if (view === 'goal') {
      goal = Math.max(1, Math.min(20, goal + d));
      store.set('goal', goal);
    } else {
      view = 'home';
      add(d);
    }
  },
  press: function () {
    party = 0;
    idle = 0;
    view = view === 'home' ? 'goal' : 'home';
  },
  tick: function (ms) {
    t += ms;
    idle += ms;
    newDay();
    if (view !== 'home' && idle > 6000) view = 'home';
    party = Math.max(0, party - ms);
    hop = Math.max(0, hop - ms / 600);
    for (var i = 0; i < 4; i++) lit[i] = Math.max(0, lit[i] - ms / 300);
    shown += (today()[2] - shown) * Math.min(1, ms / 200);
  },
  draw: function () {
    var n = today()[2], done = n >= goal;
    if (party > 0) {
      screen.clear(screen.mix(BG, BLUE, 0.25 + 0.15 * Math.sin(t / 250)));
      screen.icon('trophy', 160, 90, 88, 'yellow');
      screen.text('Goal reached', 160, 180, 32, 'white', 'middle');
      return;
    }
    screen.clear(BG);
    if (view === 'week') { history(); return; }
    water(Math.min(1, shown / goal));
    if (view === 'goal') {
      screen.icon('target', 235, 144, 40, BLUE);
      screen.text(goal, 235, 58 , 72, BLUE, 'middle');
      screen.text('Daily goal', 235, 108, 18, 'white', 'middle');
      screen.text('Turn to change', 235, 198, 14, 'gray', 'middle');
      return;
    }
    screen.text(n, 235, 52 - Math.sin(hop * Math.PI) * 8, 72, done ? 'mint' : 'white', 'middle');
    screen.text(time.clock() ? 'of ' + goal + ' glasses' : 'Waiting for time', 235, 102, time.clock() ? 18 : 14, 'gray', 'middle');
    button(0, '+1');
    button(1, '+2');
    button(2, '', 'undo');
    button(3, '', 'chart');
  }
});
