// Melty: made by typing "a pet slice of toast called Melty with a happy face that lives on my desk" in Studio Toaster.
var butter = store.get('butter', 1), jam = store.get('jam', 0), shade = store.get('shade', 2);
var t = 0, happy = 0, eat = 0, dance = 0, nap = false, drop = 0, hop = 0, v = 0;
var word = 'Hi, I am Melty', wordTime = 2500, bits = [], sx = 1, sy = 1, lift = 0, ox = 0;

function save() { store.set('butter', Math.round(butter * 100) / 100); store.set('jam', Math.round(jam * 100) / 100); store.set('shade', shade); }
function say(s) { word = s; wordTime = 1400; }
function burst(icon, color, n) {
  for (var i = 0; i < n; i++) bits.push({ x: (i % 2 ? 26 : 262) + Math.random() * 32, y: 140 + Math.random() * 50, age: -i * 110, icon: icon, color: color });
  if (bits.length > 14) bits.splice(0, bits.length - 14);
}
function X(d) { return 160 + d * sx + ox; }
function Y(d) { return 204 - (148 - d) * sy - lift; }

function slice(i, color) {
  screen.circle(X(-40), Y(40), (40 - i) * sx, color);
  screen.circle(X(40), Y(40), (40 - i) * sx, color);
  screen.box(X(-40), Y(i), 80 * sx, 66 * sy, color);
  screen.box(X(-66 + i), Y(44), (132 - 2 * i) * sx, (104 - i) * sy, color, 20 - i);
}
function eye(d) {
  var x = X(d), y = Y(66);
  if (nap) screen.arc(x, y - 4, 11, 4, 110, 250, '#3a2014', true);
  else if (happy > 0) screen.arc(x, y + 5, 11, 5, 290, 70, '#3a2014', true);
  else if (t % 3600 < 130) screen.line(x - 9, y, x + 9, y, '#3a2014', 4);
  else {
    screen.circle(x, y, 11, '#3a2014');
    screen.circle(x + 4, y - 4, 4, 'white');
    screen.circle(x - 4, y + 4, 2, 'white');
  }
}
function limbs(side, sway) {
  var wave = dance > 0 ? Math.sin(t / 110 + side) * 22 - 14 : happy > 0 ? -28 : 18;
  screen.line(X(side * 62) + sway, Y(96), X(side * 88) + sway, Y(96 + wave), '#c98235', 9);
  screen.circle(X(side * 88) + sway, Y(96 + wave), 7, '#c98235');
  screen.box(X(side * 34) - 13 + sway, 201 - lift, 26, 12, '#a8642a', 6);
}

app({
  name: 'Melty',
  key: function (n) {
    if (n === 4) { nap = !nap; dance = 0; happy = 0; eat = 0; bits = []; say(nap ? 'Night night' : 'Good to see you'); }
    else {
      nap = false;
      if (n === 1) { butter = 1; drop = 1; eat = 900; say('Ooh, butter'); }
      if (n === 2) { jam = 1; eat = 900; say('Jammy'); burst('heart', '#ff4d6d', 3); }
      if (n === 3) { dance = 4000; say('Dance party'); burst('music', '#7fe0ff', 8); }
    }
    save();
  },
  press: function () {
    nap = false; happy = 1400; v = 0.16; say('I love you'); burst('heart', '#ff7ab8', 6); save();
  },
  turn: function (d) {
    nap = false; shade = Math.max(0, Math.min(6, shade + d)); happy = 500;
    say(shade === 0 ? 'Soft and pale' : shade === 6 ? 'Extra crispy' : d > 0 ? 'Toasty' : 'Cooling off');
    save();
  },
  tick: function (ms) {
    t += ms;
    butter = Math.max(0, butter - ms / 900000);
    jam = Math.max(0, jam - ms / 600000);
    happy = Math.max(0, happy - ms); eat = Math.max(0, eat - ms);
    dance = Math.max(0, dance - ms); wordTime = Math.max(0, wordTime - ms);
    drop = Math.max(0, drop - ms / 450);
    v -= ms * 0.0012; hop += v * ms;
    if (hop < 0) { hop = 0; v = 0; }
    for (var i = bits.length - 1; i >= 0; i--) {
      bits[i].age += ms;
      if (bits[i].age > 0) bits[i].y -= ms * 0.07;
      if (bits[i].age > 1500) bits.splice(i, 1);
    }
  },
  draw: function () {
    var i, b, breath = Math.sin(t / (nap ? 800 : 420));
    var beat = dance > 0 ? Math.abs(Math.sin(t / 160)) : 0;
    sy = 1 + breath * 0.018 - beat * 0.05; sx = 2 - sy;
    lift = hop + beat * 18;
    var sway = dance > 0 ? Math.sin(t / 320) * 22 : 0;
    ox = 0;

    screen.fade(0, 0, 320, 240, nap ? '#050818' : '#1d2458', nap ? '#10142e' : '#5a2d68');
    for (i = 0; i < 12; i++) screen.circle((i * 83 + 19) % 320, (i * 47 + 11) % 150, 1 + (Math.sin(t / 500 + i) > 0.6 ? 1 : 0), nap ? 'white' : '#8f86c4');
    if (nap) { screen.circle(42, 52, 22, '#ffe9a3'); screen.circle(32, 46, 20, '#070b1d'); }

    screen.box(54, 209, 212, 17, '#8d93b8', 8);
    screen.box(54, 207, 212, 13, '#e6e9f7', 6);

    limbs(-1, sway); limbs(1, sway);
    ox = sway;

    var crumb = screen.mix('#ffe8b5', '#c27c35', shade / 6);
    slice(0, screen.mix('#c98235', '#6e3512', shade / 6));
    slice(9, crumb);
    var freckle = screen.mix(crumb, '#8a4a18', 0.3);
    screen.circle(X(-48), Y(38), 4, freckle);
    screen.circle(X(46), Y(30), 3, freckle);
    screen.circle(X(50), Y(128), 4, freckle);
    screen.circle(X(-52), Y(116), 3, freckle);

    if (jam > 0.03) {
      var j = 0.4 + jam * 0.6;
      screen.circle(X(-12), Y(124), 13 * j, '#d92550');
      screen.circle(X(6), Y(121), 15 * j, '#d92550');
      screen.circle(X(20), Y(126), 10 * j, '#d92550');
      screen.line(X(10), Y(126), X(10), Y(126 + 14 * j), '#d92550', 8 * j);
      screen.circle(X(1), Y(117), 4 * j, '#ff7a93');
    }

    eye(-27); eye(27);
    screen.circle(X(-45), Y(88), 10, screen.mix(crumb, '#ff4f7b', 0.5));
    screen.circle(X(45), Y(88), 10, screen.mix(crumb, '#ff4f7b', 0.5));
    if (eat > 0 || dance > 0) {
      var open = dance > 0 ? 11 : 7 + 5 * Math.abs(Math.sin(t / 90));
      screen.circle(X(0), Y(94), open, '#3a2014');
      screen.circle(X(0), Y(94) + open * 0.4, open * 0.5, '#ff6b7d');
    } else if (nap) screen.circle(X(0), Y(94), 5 + breath * 2, '#3a2014');
    else screen.arc(X(0), Y(80), 20, 5, 115, 245, '#3a2014', true);

    if (butter > 0.02) {
      var w = 24 + 22 * butter, h = 7 + 17 * butter, fall = drop * drop * 30;
      var melt = 1 - butter;
      if (!drop) {
        screen.box(X(-30 - 10 * melt), Y(4), (60 + 20 * melt) * sx, 11, '#ffd63f', 5);
        screen.line(X(-24), Y(10), X(-24), Y(16 + 24 * melt), '#ffd63f', 9);
        screen.line(X(22), Y(10), X(22), Y(14 + 14 * melt), '#ffd63f', 7);
      }
      screen.box(X(0) - w / 2, Y(10) - h - fall, w, h, '#ffd63f', 6);
      screen.box(X(0) - w / 2 + 4, Y(10) - h - fall + 3, w - 8, 4, '#fff3a6', 2);
    } else if (!nap) {
      screen.circle(250, 80, 4, 'white');
      screen.circle(276, 56, 24, 'white');
      screen.box(261, 48, 30, 17, '#ffc928', 4);
    }
    ox = 0;

    for (i = 0; i < bits.length; i++) {
      b = bits[i];
      if (b.age > 0) screen.icon(b.icon, b.x + Math.sin(b.age / 180 + i) * 10, b.y, Math.max(20, 30 - b.age / 150), b.color);
    }
    if (nap) for (i = 0; i < 3; i++) {
      var p = (t / 2400 + i / 3) % 1;
      screen.text('z', 252 + p * 40, 110 - p * 80, p > 0.5 ? 32 : 24, screen.mix('white', '#10142e', p), 'middle');
    }
    if (wordTime > 0) screen.text(word, 160, 18, 18, 'white', 'middle');
  }
});
