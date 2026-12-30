var playing = false, muted = false;
var spin = 0, speed = 0, arm = 2, lift = 0, t = 0;
var lit = [0, 0, 0, 0], flash = 0, flashIcon = 'music', jump = 0, dir = 1;
var color = store.get('color', 0);
var colors = ['#ff8a4c', '#4cd9c0', '#ff6fa5', '#ffd166', '#8c9bff'];

function show(icon) { flashIcon = icon; flash = 800; }

function toggle() {
  playing = !playing;
  keys.media('playpause');
  lit[3] = 300;
  show(playing ? 'play' : 'pause');
}

function skip(d) {
  keys.media(d > 0 ? 'next' : 'previous');
  dir = d;
  jump = 600;
  playing = true;
  color = (color + d + colors.length) % colors.length;
  store.set('color', color);
  show(d > 0 ? 'next' : 'previous');
}

function tile(i, icon, c, on) {
  var x = 222 + (i % 2) * 46, y = 154 + Math.floor(i / 2) * 42;
  var back = on ? screen.mix('dark', c, 0.4) : 'dark';
  screen.box(x, y, 42, 38, screen.mix(back, c, lit[i] / 300), 12);
  screen.icon(icon, x + 21, y + 19, 24, lit[i] > 150 ? 'black' : 'white');
}

app({
  name: 'Record player',
  key: function (n) {
    lit[n - 1] = 300;
    if (n === 1) skip(-1);
    else if (n === 2) skip(1);
    else if (n === 3) {
      muted = !muted;
      keys.media('mute');
      show(muted ? 'mute' : 'volume');
    } else toggle();
  },
  press: function () { toggle(); },
  turn: function (d) {
    keys.media(d > 0 ? 'volumeup' : 'volumedown');
    muted = false;
    show(d > 0 ? 'volume' : 'volume-low');
  },
  tick: function (ms) {
    var i;
    t += ms;
    speed += ((playing ? 1 : 0) - speed) * Math.min(1, ms / 350);
    spin = (spin + ms * 0.2 * speed + (jump > 0 ? dir * ms * 0.6 : 0)) % 360;
    jump = Math.max(0, jump - ms);
    flash = Math.max(0, flash - ms);
    for (i = 0; i < 4; i++) lit[i] = Math.max(0, lit[i] - ms);
    var goal = jump > 250 ? 14 : playing ? 40 : 2;
    arm += (goal - arm) * Math.min(1, ms / 180);
    lift += ((jump > 250 ? 1 : 0) - lift) * Math.min(1, ms / 100);
  },
  draw: function () {
    var c = colors[color], i, r, a;
    var cx = 112, cy = 120;
    screen.fade(0, 0, 320, 240, '#21184a', '#080612');

    screen.circle(cx, cy + 3, 104, '#07050d');
    if (flash > 0) screen.ring(cx, cy, 108, screen.mix('#151030', c, flash / 800), 4);
    screen.circle(cx, cy, 102, '#4a4763');
    screen.circle(cx, cy, 100, '#101015');
    for (r = 92; r > 46; r -= 9) screen.ring(cx, cy, r, '#23222e', 1);
    screen.arc(cx, cy, 94, 46, 28, 62, '#24232f');
    screen.arc(cx, cy, 94, 46, 208, 242, '#24232f');
    screen.arc(cx, cy, 80, 2, spin, spin + 50, '#6b6885', true);
    screen.arc(cx, cy, 62, 2, spin + 180, spin + 215, '#56536e', true);

    screen.circle(cx, cy, 40, c);
    screen.arc(cx, cy, 34, 7, spin, spin + 100, screen.mix(c, 'white', 0.55), true);
    screen.arc(cx, cy, 34, 7, spin + 180, spin + 280, screen.mix(c, 'black', 0.35), true);
    if (flash > 0) {
      screen.circle(cx, cy, 29, '#101015');
      screen.icon(flashIcon, cx, cy, 36, 'white');
    } else {
      a = spin * Math.PI / 180;
      screen.circle(cx + Math.sin(a) * 18, cy - Math.cos(a) * 18, 5, '#101015');
      screen.circle(cx, cy, 4, 'white');
    }

    if (playing && !muted) {
      for (i = 0; i < 2; i++) {
        var p = (t / 2200 + i * 0.5) % 1;
        screen.icon('music', 298 + Math.sin(p * 6 + i) * 5, 130 - p * 112, 22,
          screen.mix(c, '#19123a', p));
      }
    }

    a = arm * Math.PI / 180;
    var px = 258, py = 34;
    var nx = px - Math.sin(a) * 96, ny = py + Math.cos(a) * 96 - lift * 6;
    screen.circle(px, py, 20, '#37334f');
    screen.line(px, py, px + Math.sin(a) * 22, py - Math.cos(a) * 22, '#8b88a3', 8);
    screen.line(px, py, nx, ny, '#d9d8e6', 5);
    screen.line(nx, ny, nx - Math.sin(a) * 14, ny + Math.cos(a) * 14, c, 13);
    screen.circle(px, py, 9, '#d9d8e6');

    tile(0, 'previous', c, false);
    tile(1, 'next', c, false);
    tile(2, muted ? 'mute' : 'volume', c, muted);
    tile(3, playing ? 'pause' : 'play', c, playing);
  }
});
