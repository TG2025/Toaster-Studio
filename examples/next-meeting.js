var list = null, got = 0, at = 0, problem = '', t = 0, hop = 0;
var C = '#6ea8ff', HOT = '#ff8a3d', NOW = '#3ddc97';

function left(e) { return e['in'] - (time.ms() - got) / 1000; }
function rest(e) { return e.left - (time.ms() - got) / 1000; }
function words(s) {
  var m = Math.max(0, Math.ceil(s / 60));
  if (m < 60) return { n: String(m), w: m === 1 ? 'minute' : 'minutes' };
  if (m < 600) return { n: Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + m % 60, w: 'hours' };
  return null;
}
function cut(s, w, size) { s = String(s || 'Busy'); if (screen.width(s, size) <= w) return s; while (s.length > 1 && screen.width(s + '...', size) > w) s = s.slice(0, -1); return s.replace(/ +$/, '') + '...'; }
function coming() { var out = [], i; for (i = 0; list && i < list.length; i++) if (!list[i].allDay && rest(list[i]) > 0) out.push(list[i]); return out; }

app({
  name: 'Next meeting',
  setup: [{ id: 'calendar', type: 'link', label: 'Your calendar', url: 'https://calendar.google.com/calendar/u/0/r/settings', steps: ['Open Google Calendar on a computer, then Settings.', 'On the left, click your own calendar.', 'Scroll to "Secret address in iCal format" and copy it.', 'Paste it here. Outlook and Apple calendar links work too.'] }],
  start: function () {
    net.get('{calendar}', {
      every: 300, as: 'calendar', take: 8,
      sample: [{ title: 'Design review', place: 'Room 2', allDay: false, day: 'Today', clock: '10:30', end: '11:15', 'in': 720, left: 3420 }, { title: 'Lunch with Sam', place: '', allDay: false, day: 'Today', clock: '12:30', end: '13:30', 'in': 7920, left: 11520 }, { title: 'Sprint planning', place: 'Online', allDay: false, day: 'Tomorrow', clock: '09:00', end: '10:00', 'in': 81720, left: 85320 }]
    }, function (data, error) { if (data) { list = data; got = time.ms(); } problem = error; });
  },
  turn: function (d) { var n = coming().length; if (n) { at = Math.max(0, Math.min(n - 1, at + d)); hop = 1; } },
  press: function () { at = 0; hop = 1; },
  key: function (n) { this.turn(n % 2 ? -1 : 1); },
  tick: function (ms) { t += ms; hop = Math.max(0, hop - ms / 220); },
  draw: function () {
    screen.clear('#080b14');
    var all = coming(), e = all[Math.min(at, all.length - 1)], pulse = 0.5 + 0.5 * Math.sin(t / 350);
    if (!e) {
      var fine = list && !problem;
      screen.circle(160, 90, 50, screen.mix('#080b14', fine ? NOW : C, 0.22));
      screen.icon(fine ? 'coffee' : 'calendar', 160, 90, 56, fine ? NOW : C);
      screen.text(fine ? 'Nothing planned' : problem === 'setup' || problem === 'key' ? 'Connect your calendar' : problem ? 'No connection' : 'Opening your day', 160, 170, 24, 'white', 'middle');
      screen.text(fine ? 'Enjoy the quiet' : problem === 'setup' || problem === 'key' ? 'on toastygear.com' : problem ? 'Trying again soon' : '', 160, 200, 18, 'gray', 'middle');
      return;
    }
    var s = left(e), on = s <= 0, c = on ? NOW : s < 300 ? HOT : C, w = words(on ? rest(e) : s), part = on ? rest(e) / Math.max(60, e.left - e['in']) : Math.min(1, s / 3600), y = 6 * hop;
    if (!on && s < 60) screen.clear(screen.mix('#080b14', HOT, 0.15 + 0.2 * pulse));
    screen.ring(90, 92, 74, screen.mix('#080b14', c, 0.22), 12);
    if (w) screen.arc(90, 92, 74, 12, 0, Math.max(4, 360 * part), c, true);
    if (w) { screen.text(w.n, 90, 84, w.n.length > 2 ? 40 : 56, 'white', 'middle'); screen.text(w.w, 90, 118, 14, 'gray', 'middle'); }
    else screen.icon('calendar', 90, 92, 56, c);
    screen.text(on ? 'Now, ends in' : s < 300 ? 'Almost' : e.day, 186, 34, 18, c);
    screen.text(on ? e.end : e.clock, 186, 58, 40, 'white');
    screen.text(on ? (w ? w.n + ' ' + w.w : '') : 'until ' + e.end, 186, 108, 18, 'gray');
    screen.box(12, 180 - y, 296, 48, 'dark', 16);
    screen.icon(e.place ? 'pin' : 'users', 36, 204 - y, 24, c);
    screen.text(cut(e.title, 220, 18), 58, e.place ? 186 - y : 194 - y, 18, 'white');
    if (e.place) screen.text(cut(e.place, 220, 14), 58, 207 - y, 14, 'gray');
    for (var i = 0; i < all.length && all.length > 1; i++) screen.circle(296, 204 - y + (i - (all.length - 1) / 2) * 7, i === at ? 3 : 1.5, i === at ? 'white' : '#6e6e73');
  }
});
