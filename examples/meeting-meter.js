var people = store.get('people', 5);
var rate = store.get('rate', 50);
var cur = store.get('cur', 0);
var cost = store.get('cost', 0);
var secs = store.get('secs', 0);
var currencies = ['$', 'EUR', 'GBP', 'CHF'];
var running = false, shown = cost, show = '', showT = 0, anim = 0;
var gold = '#ffc93c';

function save() {
  store.set('people', people);
  store.set('rate', rate);
  store.set('cur', cur);
  store.set('cost', cost);
  store.set('secs', Math.floor(secs));
}

function two(n) { return (n < 10 ? '0' : '') + n; }

function clock(s) {
  s = Math.floor(s);
  var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
}

function money(v) {
  if (v < 1000) return v.toFixed(2);
  var s = '' + Math.floor(v), out = '';
  while (s.length > 3) {
    out = ',' + s.slice(-3) + out;
    s = s.slice(0, -3);
  }
  return s + out;
}

function flash(what) { show = what; showT = 1100; }

function coin(x, y) {
  screen.box(x, y, 24, 7, '#c98a12', 3);
  screen.box(x, y, 24, 5, gold, 2);
  screen.box(x + 5, y + 1, 9, 2, '#fff0b8', 1);
}

function coins() {
  var unit = 5, i, col, row;
  while (shown / unit >= 80) unit *= 10;
  var count = shown / unit, full = Math.floor(count);
  if (!running && secs === 0) {
    screen.circle(160, 188, 38, screen.mix('#090d1c', gold, 0.18));
    screen.icon('coins', 160, 188, 48, gold);
    return;
  }
  for (i = 0; i < 10; i++) screen.box(13 + i * 30, 234, 24, 3, screen.mix('black', gold, 0.22), 1);
  for (i = 0; i < full; i++) {
    col = Math.floor(i / 8);
    row = i % 8;
    coin(13 + col * 30, 224 - row * 9);
  }
  if (running) {
    col = Math.floor(full / 8);
    row = full % 8;
    var p = (anim % 700) / 700;
    var end = 224 - row * 9;
    coin(13 + col * 30, 150 + (end - 150) * p * p);
  }
}

app({
  name: 'Meeting meter',
  turn: function (d) {
    people = Math.max(1, Math.min(200, people + d));
    flash('people');
    save();
  },
  press: function () {
    running = !running;
    showT = 0;
    save();
  },
  key: function (n) {
    if (n === 1) { rate = Math.max(5, rate - 5); flash('rate'); }
    if (n === 2) { rate = Math.min(1000, rate + 5); flash('rate'); }
    if (n === 3) { running = false; cost = 0; shown = 0; secs = 0; showT = 0; }
    if (n === 4) { cur = (cur + 1) % currencies.length; flash('rate'); }
    save();
  },
  tick: function (ms) {
    showT = Math.max(0, showT - ms);
    if (running) {
      anim += ms;
      secs += ms / 1000;
      cost += people * rate * ms / 3600000;
      if (Math.floor(secs) % 10 === 0 && Math.floor(secs - ms / 1000) % 10 !== 0) save();
    }
    shown += (cost - shown) * Math.min(1, ms / 150);
    if (Math.abs(cost - shown) < 0.005) shown = cost;
  },
  draw: function () {
    screen.fade(0, 0, 320, 240, '#101a38', '#05070f');
    var c = currencies[cur], i;

    if (showT > 0 && show === 'people') {
      var rows = Math.ceil(Math.min(people, 30) / 10);
      for (i = 0; i < Math.min(people, 30); i++) {
        var inRow = Math.min(10, Math.min(people, 30) - Math.floor(i / 10) * 10);
        screen.icon('user', 160 - (inRow - 1) * 14 + (i % 10) * 28, 40 + Math.floor(i / 10) * 30 + (3 - rows) * 15, 26, gold);
      }
      screen.text(people, 160, 160, 72, 'white', 'middle');
      screen.text(people === 1 ? 'person' : 'people', 160, 213, 24, 'gray', 'middle');
      return;
    }
    if (showT > 0 && show === 'rate') {
      screen.icon('wallet', 160, 52, 48, gold);
      screen.text(c + ' ' + rate, 160, 128, 56, 'white', 'middle');
      screen.text('per person, per hour', 160, 190, 18, 'gray', 'middle');
      return;
    }

    screen.icon('users', 26, 26, 28, gold);
    screen.text(people, 48, 17, 24, 'white', 'left');
    screen.text(clock(secs), 306, 17, 24, running ? 'white' : 'gray', 'right');
    screen.circle(160, 26, 5, running ? screen.mix('#101a38', 'red', 0.6 + 0.4 * Math.sin(anim / 250)) : 'dim');

    var s = money(shown);
    var cw = screen.width(c, 24);
    var size = screen.fit(s, 288 - cw, 72);
    var x = 160 - (cw + 8 + screen.width(s, size)) / 2;
    screen.text(c, x, 80, 24, gold, 'left');
    screen.text(s, x + cw + 8 + screen.width(s, size) / 2, 89, size, 'white', 'middle');

    var line = c + ' ' + money(people * rate / 60) + ' a minute';
    if (!running) line = secs > 0 ? 'Paused' : 'Press the knob to start';
    screen.text(line, 160, 134, 18, 'gray', 'middle');
    coins();
  }
});
