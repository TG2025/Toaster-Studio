// Egg timer: made by typing "egg timer" in Studio Toaster.
var kinds = [
  { name: 'Soft', sec: 360, yolk: '#ff8a1f', core: '#ff7a00' },
  { name: 'Jammy', sec: 450, yolk: '#ffa726', core: '#f57c00' },
  { name: 'Medium', sec: 540, yolk: '#ffc533', core: '#ffa726' },
  { name: 'Hard', sec: 660, yolk: '#ffe066', core: '#ffe680' }
];
var saved = store.get('sec', null);
var sel = store.get('sel', 1);
var state = 'pick', cur = 0, left = 0, total = 1, t = 0, bubbles = [];
var i;
if (saved) for (i = 0; i < 4; i++) kinds[i].sec = saved[i];
for (i = 0; i < 16; i++) bubbles.push({ x: 10 + Math.random() * 300, y: 110 + Math.random() * 130, r: 2 + Math.random() * 4 });

function clock(sec) {
  sec = Math.ceil(sec);
  var s = sec % 60;
  return Math.floor(sec / 60) + ':' + (s < 10 ? '0' : '') + s;
}
function cook(n) {
  cur = n; sel = n; store.set('sel', n);
  total = left = kinds[n].sec;
  state = 'cook';
}
function egg(x, y, s, color) {
  for (var j = 0; j <= 18; j++) {
    var p = j / 18;
    screen.circle(x, y + (-24 + 36 * p) * s, (33 + 15 * Math.sin(p * Math.PI / 2)) * s, color);
  }
}
function half(x, y, s, n) {
  var k = kinds[n];
  egg(x, y, s, '#fffaf0');
  screen.circle(x, y + 9 * s, 27 * s, k.yolk);
  screen.circle(x, y + 9 * s, (n === 3 ? 17 : 15) * s, k.core);
  if (n === 0) {
    screen.line(x + 12 * s, y + 24 * s, x + 17 * s, y + 43 * s, k.yolk, 11 * s);
  }
  if (n < 2) screen.circle(x - 10 * s, y - 1 * s, 6 * s, '#ffd58a');
}
function cooking() {
  var k = kinds[cur], j, b, x;
  var moving = state === 'cook';
  screen.fade(0, 0, 320, 240, '#070b18', '#0d1c3a');
  screen.fade(0, 130, 320, 110, '#1f6fb8', '#0c2f66');
  for (x = 0; x <= 336; x += 28) screen.circle(x - (t / 40) % 28, 138 + Math.sin(t / 250 + x) * 2, 15, '#1f6fb8');
  var bob = Math.sin(t / 260) * 5;
  var ex = 160 + Math.sin(t / 410) * 4, ey = 154 + bob;
  egg(ex, ey, 1, '#ffe9c7');
  egg(ex - 3, ey - 2, 0.92, '#fff4de');
  var blink = t % 3200 < 140;
  for (j = -1; j <= 1; j += 2) {
    if (blink) screen.line(ex + j * 17 - 5, ey - 6, ex + j * 17 + 5, ey - 6, '#3a2a2a', 3);
    else {
      screen.circle(ex + j * 17, ey - 6, 5, '#3a2a2a');
      screen.circle(ex + j * 17 + 2, ey - 8, 1.8, 'white');
    }
    screen.circle(ex + j * 29, ey + 7, 6, '#ffb3a7');
  }
  screen.arc(ex, ey + 2, 10, 3, 120, 240, '#3a2a2a', true);
  for (j = -1; j < 14; j++) screen.circle(j * 28 + (t / 30) % 28, 196 + Math.sin(t / 220 + j * 2) * 3, 17, '#1a5a9e');
  screen.fade(0, 198, 320, 42, '#1a5a9e', '#0c2f66');
  for (j = 0; j < bubbles.length; j++) {
    b = bubbles[j];
    if (Math.abs(b.x - 160) > 62 || b.y > 188) screen.ring(b.x, b.y, b.r, '#a8dcff', 1.5);
  }
  screen.box(16, 218, 288, 10, '#08214a', 5);
  screen.box(16, 218, Math.max(10, 288 * (1 - left / total)), 10, '#ffc533', 5);
  screen.text(clock(left), 160, 36, 56, 'white', 'middle');
  screen.text(moving ? k.name : 'Paused', 160, 76, 18, moving ? '#ffc533' : 'gray', 'middle');
}

app({
  name: 'Egg timer',
  key: function (n) {
    if (state === 'pick') cook(n - 1);
    else state = 'pick';
  },
  press: function () {
    if (state === 'pick') cook(sel);
    else if (state === 'cook') state = 'pause';
    else if (state === 'pause') state = 'cook';
    else state = 'pick';
  },
  turn: function (d) {
    if (state === 'pick') {
      sel = (sel + d + 400) % 4;
      store.set('sel', sel);
    } else if (state !== 'done') {
      var add = d * 15;
      add = Math.max(add, Math.min(0, 15 - left));
      left += add;
      total = Math.max(15, total + add);
      kinds[cur].sec = Math.ceil(total);
      store.set('sec', [kinds[0].sec, kinds[1].sec, kinds[2].sec, kinds[3].sec]);
    }
  },
  tick: function (ms) {
    t += ms;
    if (state !== 'cook') return;
    left -= ms / 1000;
    if (left <= 0) { left = 0; state = 'done'; }
    for (var j = 0; j < bubbles.length; j++) {
      var b = bubbles[j];
      b.y -= ms * b.r * 0.012;
      if (b.y < 126) { b.y = 244; b.x = 10 + Math.random() * 300; }
    }
  },
  draw: function () {
    var j;
    if (state === 'pick') {
      screen.clear('#070b18');
      for (j = 0; j < 4; j++) {
        var x = 12 + (j % 2) * 154, y = 12 + Math.floor(j / 2) * 114;
        screen.box(x, y, 142, 102, '#172038', 20);
        if (j === sel) screen.frame(x, y, 142, 102, '#ffc533', 20, 3);
        half(x + 71, y + 39 + (j === sel ? Math.sin(t / 250) * 2 : 0), 0.5, j);
        screen.text(kinds[j].name, x + 12, y + 75, 18, 'white', 'left');
        screen.text(clock(kinds[j].sec), x + 130, y + 76, 14, 'gray', 'right');
      }
    } else if (state === 'done') {
      var pulse = 0.5 + 0.5 * Math.sin(t / 300);
      screen.clear(screen.mix('#070b18', '#1f6fb8', 0.25 + 0.4 * pulse));
      for (j = 0; j < 6; j++) {
        screen.icon('sparkle', 160 + (j % 2 ? 1 : -1) * (j < 2 ? 100 : j < 4 ? 126 : 92),
          j < 2 ? 42 : j < 4 ? 96 : 150, 22 + Math.sin(t / 200 + j * 2) * 4, '#ffc533');
      }
      half(160, 86 - pulse * 5, 1.1, cur);
      screen.text('Ready', 160, 182, 40, 'white', 'middle');
      screen.text(kinds[cur].name + ' egg', 160, 218, 18, 'white', 'middle');
    } else {
      cooking();
    }
  }
});
