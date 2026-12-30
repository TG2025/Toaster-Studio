// Zoom Buttons: made by typing "mute and camera buttons for zoom" in Studio Toaster.
var mac = store.get('mac', true);
var on = store.get('on', [true, true, false]);
var lit = [0, 0, 0, 0], held = [-1, -1, -1, -1], note = '', noteTime = 0, t = 0;

function save() { store.set('on', on); }
function say(s) { note = s; noteTime = 1200; }

function big(i, x, icon, label, isOn) {
  var bg = isOn ? 'dark' : '#e5383b';
  var down = held[i] >= 0 ? 3 : 0;
  bg = screen.mix(bg, 'white', lit[i] * 0.35);
  screen.box(x + down, 12 + down, 142 - down * 2, 136 - down * 2, bg, 22);
  screen.circle(x + 71, 66, 38, isOn ? screen.mix('dark', '#4be3a0', 0.2) : screen.mix('#e5383b', 'black', 0.2));
  screen.icon(icon, x + 71, 66, 48, isOn ? '#4be3a0' : 'white');
  screen.text(label, x + 71, 126, 18, 'white', 'middle');
}

function small(i, x, icon, label, active) {
  var bg = screen.mix(active ? '#4be3a0' : 'dark', 'white', lit[i] * 0.35);
  var down = held[i] >= 0 ? 2 : 0;
  screen.box(x + down, 158 + down, 142 - down * 2, 54 - down * 2, bg, 18);
  screen.icon(icon, x + 34, 185, 28, active ? 'black' : '#4be3a0');
  screen.text(label, x + 90, 185, 18, active ? 'black' : 'white', 'middle');
}

app({
  name: 'Zoom Buttons',
  key: function (n) { held[n - 1] = 0; lit[n - 1] = 1; },
  keyUp: function (n) {
    var i = n - 1;
    if (held[i] < 0) return;
    if (held[i] < 700 || i === 3) {
      if (i === 0) keys.send(mac ? 'cmd+shift+a' : 'alt+a');
      if (i === 1) keys.send(mac ? 'cmd+shift+v' : 'alt+v');
      if (i === 2) keys.send('alt+y');
      if (i === 3) keys.send(mac ? 'cmd+shift+h' : 'alt+h');
      if (i < 3) { on[i] = !on[i]; save(); }
      lit[i] = 1;
    }
    held[i] = -1;
  },
  turn: function (d) {
    keys.media(d > 0 ? 'volumeup' : 'volumedown');
    say(d > 0 ? 'Volume up' : 'Volume down');
  },
  press: function () {
    mac = !mac;
    store.set('mac', mac);
    say(mac ? 'Now using Mac' : 'Now using Windows');
  },
  tick: function (ms) {
    t += ms;
    noteTime = Math.max(0, noteTime - ms);
    for (var i = 0; i < 4; i++) {
      lit[i] = Math.max(0, lit[i] - ms / 300);
      if (i < 3 && held[i] >= 0 && held[i] < 700) {
        held[i] += ms;
        if (held[i] >= 700) {
          on[i] = !on[i];
          save();
          lit[i] = 1;
          say('Picture corrected');
        }
      } else if (held[i] >= 0) {
        held[i] += ms;
      }
    }
  },
  draw: function () {
    screen.clear('#070b16');
    big(0, 12, on[0] ? 'mic' : 'mic-off', on[0] ? 'Mic on' : 'Muted', on[0]);
    big(1, 166, on[1] ? 'video' : 'video-off', on[1] ? 'Camera on' : 'Camera off', on[1]);
    small(2, 12, 'hand', on[2] ? 'Raised' : 'Hand', on[2]);
    small(3, 166, 'chat', 'Chat', false);
    screen.text(noteTime > 0 ? note : (mac ? 'Mac' : 'Windows'), 160, 226, 14, noteTime > 0 ? 'white' : 'gray', 'middle');
  }
});
