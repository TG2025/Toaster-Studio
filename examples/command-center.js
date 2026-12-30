var A = '#ff7a1a', UP = '#36d98b', DOWN = '#ff5b5b', RED = '#ff2d2d', CARD = '#141416', SOFT = '#8f8f99', LOW = '#2c2c31', DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var MAC = setup.get('computer', 'Mac') !== 'Windows', city = setup.get('city', { name: 'Amsterdam', lat: 52.37, lon: 4.9 });
var page = store.get('page', 0), minutes = store.get('minutes', 25), done = store.get('done', { d: '', n: 0 }), age = 0, t = 0, hop = 0, last = 0;
var wx = null, meets = null, got = 0, news = null, why = { Weather: '', Calendar: '', News: '', Bitcoin: '', Ethereum: '' }, step = 0;
var coins = [{ name: 'Bitcoin', id: 'BTC', now: 0, open: 0, shown: 0 }, { name: 'Ethereum', id: 'ETH', now: 0, open: 0, shown: 0 }];
var at = 0, pos = 0, item = 0, side = 0, lines = [], size = 32, state = 'set', left = 0, dial = 0, muted = false, wave = 0, bars = 0, bannerFor = 0, told = '', party = 0;

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function ease(v) { v = 1 - clamp(v); return 1 - v * v * v; }
function two(n) { return (n < 10 ? '0' : '') + n; }
function comma(n) { n = String(Math.round(n)); return n.length > 3 ? comma(n.slice(0, -3)) + ',' + n.slice(-3) : n; }
function cut(s, w, z) { s = String(s || ''); if (screen.width(s, z) <= w) return s; while (s.length > 1 && screen.width(s + '...', z) > w) s = s.slice(0, -1); return s + '...'; }
function wrap(s, w, z) { var o = [], a = '', p = String(s || '').split(' '), k; for (k = 0; k < p.length; k++) { if (a && screen.width(a + ' ' + p[k], z) > w) { o.push(a); a = ''; } a += (a ? ' ' : '') + p[k]; } o.push(a); return o; }
function say(e) { return e === 'setup' ? 'not connected' : e === 'key' ? 'link refused' : e === 'offline' ? 'no Wi-Fi' : e === 'busy' ? 'too busy' : 'no answer'; }
function starts(m) { return m['in'] - (time.ms() - got) / 1000; }
function ends(m) { return m.left - (time.ms() - got) / 1000; }
function count(s) { s = Math.max(0, Math.ceil(s)); return s >= 36000 ? Math.floor(s / 3600) + ' h' : s >= 3600 ? Math.floor(s / 3600) + ':' + two(Math.floor(s / 60) % 60) + ' h' : Math.floor(s / 60) + ':' + two(s % 60); }
function next() { for (var k = 0; meets && k < meets.length; k++) if (!meets[k].allDay && starts(meets[k]) > 0) return meets[k]; return null; }
function live() { for (var k = 0; meets && k < meets.length; k++) if (!meets[k].allDay && starts(meets[k]) <= 0 && ends(meets[k]) > 0) return meets[k]; return null; }
function today() { var c = time.clock(); return c ? c.day + '-' + c.month : ''; }
function sky(s) { s = String(s); return s.indexOf('thunder') >= 0 ? 'lightning' : s.indexOf('snow') >= 0 || s.indexOf('sleet') >= 0 ? 'snow' : s.indexOf('rain') >= 0 ? 'rain' : s.indexOf('cloud') >= 0 || s.indexOf('fog') >= 0 ? 'cloud' : s.indexOf('night') >= 0 ? 'moon' : 'sun'; }
function story() { if (item > 4 || !news || !news[item]) return; size = 32; lines = wrap(news[item].title, 288, 32); if (lines.length > 4) { size = 24; lines = wrap(news[item].title, 288, 24).slice(0, 5); } }

// One source at a time: each answer starts the next question.
function load(n) {
  if (n !== step) return; step++;
  if (n === 0) net.get('{calendar}', {
    as: 'calendar', every: 300, take: 6,
    sample: [{ title: 'Team call', allDay: false, day: 'Today', clock: '14:00', end: '14:45', 'in': -1080, left: 1620 }, { title: 'Design review', allDay: false, day: 'Today', clock: '15:00', end: '15:30', 'in': 2540, left: 4340 }, { title: 'Coffee with Sam', allDay: false, day: 'Today', clock: '16:30', end: '17:00', 'in': 7940, left: 9740 }, { title: 'Launch planning', allDay: false, day: 'Tomorrow', clock: '09:30', end: '10:30', 'in': 69140, left: 72740 }, { title: 'Lunch with the team', allDay: false, day: 'Tomorrow', clock: '12:30', end: '13:30', 'in': 79940, left: 83540 }]
  }, function (d, e) { if (d || e === 'empty') { meets = d || []; got = time.ms(); at = Math.min(at, Math.max(0, meets.length - 1)); why.Calendar = ''; } else why.Calendar = e; load(1); });
  if (n === 1 || n === 2) coin(coins[n - 1], n === 1 ? 74210 : 2318.4, n === 1 ? 72480 : 2344.9, n + 1);
  if (n === 3) net.get('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={city.lat}&lon={city.lon}', {
    every: 1800, pick: { temp: 'properties.timeseries.0.data.instant.details.air_temperature', sky: 'properties.timeseries.0.data.next_1_hours.summary.symbol_code' }, sample: { temp: 8.4, sky: 'partlycloudy_day' }
  }, function (d, e) { if (d) wx = d; why.Weather = e; load(4); });
  if (n === 4) net.get('https://feeds.bbci.co.uk/news/world/rss.xml', {
    as: 'feed', every: 300, take: 5,
    sample: [{ title: 'Example: Leaders agree on a plan for cleaner oceans', day: 'Today', clock: '13:40' }, { title: 'Example: New species found deep in the Pacific', day: 'Today', clock: '12:15' }, { title: 'Example: Night trains return to eleven cities', day: 'Today', clock: '11:02' }, { title: 'Example: A bridge of paper holds ten people', day: 'Today', clock: '09:30' }, { title: 'Example: Quietest town in the world looks for a mayor', day: 'Today', clock: '08:05' }]
  }, function (d, e) { if (d) { news = d; story(); } why.News = e; });
}
function coin(c, price, open, after) {
  net.get('https://api.exchange.coinbase.com/products/' + c.id + '-EUR/stats', { every: 60, pick: { last: 'last|number', open: 'open|number' }, sample: { last: price, open: open } },
    function (d, e) { if (d && d.last) { c.now = d.last; c.open = d.open || d.last; if (!c.shown) c.shown = d.last * 0.94; } why[c.name] = e; load(after); });
}
function go(n) { last = page; page = n; age = 0; store.set('page', n); if (n === 1) { at = 0; pos = -1.5; } if (n === 2) { item = 0; story(); side = 0; } if (n === 3) dial = 0; }

function home() {
  var c = time.clock(), p = spring(age / 420), s = c ? c.hour + ':' + two(c.minute) : '', m = next(), k, x;
  if (s) {
    x = 160 - screen.width(s, 96) / 2; screen.text(s, x, 32 - (1 - p) * 90, 96, 'white');
    screen.box(16, 128, 288, 3, LOW, 1); screen.box(16, 128, 288 * (c.second + (t % 1000) / 1000) / 60 * ease(age / 600), 3, A, 1);   // the seconds of this minute
    screen.text(DAYS[c.weekday] + ' ' + c.day, 16, 10, 18, A); screen.text(cut(city.name, 150, 18), 304, 10, 18, SOFT, 'right');
  } else screen.text('One moment', 160, 72, 32, SOFT, 'middle');
  p = spring(age / 420 - 0.25); if (p > 0.1) {
    screen.box(16, 142 + (1 - p) * 60, 288, 42, CARD, 14); x = m ? starts(m) : 0; screen.icon(m ? 'bell' : 'coffee', 38, 163 + (1 - p) * 60, 24, A);
    screen.text(m ? cut(m.title, 150, 18) : meets ? 'Nothing planned' : why.Calendar ? 'Calendar: ' + say(why.Calendar) : 'Reading your day', 58, 152 + (1 - p) * 60, 18, 'white');
    if (m) screen.text(count(x), 292, 149 + (1 - p) * 60, 24, A, 'right');
  }
  for (k = 0; k < 2; k++) {
    p = spring(age / 420 - 0.45 - k * 0.15); if (p < 0.1) continue; x = 16 + k * 118 - (k ? 0 : (1 - p) * 100) + (k ? (1 - p) * 100 : 0);
    screen.box(x, 192, k ? 170 : 110, 40, CARD, 14);
    if (!k) { screen.icon(wx ? sky(wx.sky) : 'thermometer', x + 24, 212 + 2 * Math.sin(t / 500), 24, A); s = wx ? String(Math.round(wx.temp)) : why.Weather ? '-' : '...'; screen.text(s, x + 46, 198, 24, 'white'); if (wx) screen.ring(x + 52 + screen.width(s, 24), 206, 4, 'white', 2); }
    else { m = coins[0]; screen.icon('coin', x + 22, 212, 24, m.now ? m.now >= m.open ? UP : DOWN : SOFT); screen.text(m.now ? comma(m.shown) : why.Bitcoin ? say(why.Bitcoin) : '...', x + 40, 198, 24, 'white'); if (m.now) screen.icon(m.now >= m.open ? 'up' : 'down', x + 150, 212 + 2 * Math.sin(t / 260), 20, m.now >= m.open ? UP : DOWN); }
  }
}
function day() {
  var k, y, m, me, on, x = 78; screen.line(x, 0, x, 240, LOW, 3);
  if (!meets || !meets.length) { screen.icon(meets ? 'coffee' : 'calendar', 180, 96, 64, A); screen.text(meets ? 'All clear' : why.Calendar ? 'Calendar: ' + say(why.Calendar) : 'Reading your day', 190, 160, 18, 'white', 'middle'); return; }
  for (k = 0; k < Math.min(5, meets.length); k++) {
    m = meets[k]; me = clamp(1 - Math.abs(k - pos)); y = 120 + (k - pos) * (74 + 8 * me); if (y < -50 || y > 290) continue; on = !m.allDay && starts(m) <= 0 && ends(m) > 0;
    screen.box(94, y - 24 - 14 * me, 214, 48 + 28 * me, screen.mix(CARD, A, me), 18);
    screen.circle(x, y, 6 + 5 * me, me > 0.5 ? A : '#55555e'); if (me > 0.6) { screen.ring(x, y, 11 + (t % 1200) / 100, screen.mix(A, 'black', (t % 1200) / 1200), 2); screen.circle(x, y, 4, 'white'); }
    screen.text(m.allDay ? 'All day' : m.clock, 62, y - 10, 18, me > 0.5 ? 'white' : SOFT, 'right'); if (me > 0.5 && m.day !== 'Today') screen.text(m.day.slice(0, 8), 62, y + 12, 12, SOFT, 'right');
    screen.text(cut(m.title, 186, me > 0.6 ? 24 : 18), 108, y - (me > 0.6 ? 28 : 10), me > 0.6 ? 24 : 18, me > 0.5 ? 'black' : 'white');
    if (me > 0.6) screen.text(m.allDay ? 'The whole day' : on ? 'Now, until ' + m.end : 'in ' + count(starts(m)), 108, y + 6, 18, 'black');
  }
}
function world() {
  var k, y, x = side * 60, c, p; for (k = 0; k < 7; k++) screen.box(16 + k * 14 + (k > item ? 14 : 0), 224, k === item ? 22 : 8, 5, k === item ? A : LOW, 2);
  if (item < 5) {
    screen.icon('globe', 28, 25 + 2 * Math.sin(t / 500), 24, A); screen.text('BBC World', 48, 15, 18, A);
    if (!news || !news[item]) { screen.text(why.News ? 'News: ' + say(why.News) : 'Getting the news', 16, 100, 24, 'white'); return; }
    screen.text(news[item].day === 'Today' ? news[item].clock : news[item].day, 304, 15, 18, SOFT, 'right');
    for (k = 0; k < lines.length; k++) { p = ease((age - k * 70) / 320); if (p > 0.05) screen.text(lines[k], 16 + x + (1 - p) * 120, 52 + k * (size + 7), size, screen.mix('black', 'white', p)); }
    return;
  }
  c = coins[item - 5]; k = c.now >= c.open; y = k ? UP : DOWN; p = spring(age / 450);
  screen.text(c.name, 16 + x, 15, 24, 'white'); if (!c.now) { screen.text(why[c.name] ? 'Coinbase: ' + say(why[c.name]) : 'Getting the price', 16, 100, 24, 'white'); return; }
  screen.text(comma(c.shown), 16 + x, 62, 72, 'white'); screen.text('euro', 304, 18, 18, SOFT, 'right');
  screen.box(16, 156, 170 * p, 48, y, 24 * p); if (p > 0.8) { screen.icon(k ? 'up' : 'down', 44, 180 + (k ? -3 : 3) * Math.sin(t / 200), 32, 'black'); screen.text(Math.abs((c.now / c.open - 1) * 100).toFixed(2) + '%', 66, 163, 32, 'black'); }
}
function focus() {
  var full = minutes * 60, part = state === 'set' ? minutes / 60 : left / full, k, a, s, h, p = ease(age / 500);
  if (state === 'done') {
    a = 0.5 + 0.5 * Math.sin(t / 250); screen.circle(160, 98, (56 + 6 * a) * spring(party / 400), A); screen.icon('check', 160, 98, 64, 'black'); screen.text(done.n === 1 ? 'First one today' : done.n + ' today', 160, 192, 32, 'white', 'middle');
    for (k = 0; k < 28; k++) { a = party / 1000 - (k % 7) * 0.02; s = (k * 61) % 97 / 97 - 0.5; h = 100 - (90 + (k * 43) % 170) * a + 260 * a * a; screen.box(160 + s * 480 * Math.min(1, a), a > 1 && party < 7000 ? (k * 53 + party * (0.06 + k % 4 * 0.02)) % 260 - 10 : h, 3 + 7 * Math.abs(Math.sin(t / 110 + k)), 9, k % 3 ? k % 3 > 1 ? 'white' : A : '#ffc08a', 1); } return;
  }
  for (k = 0; k < 60; k += 5) { a = k * 0.10472; screen.line(160 + 112 * Math.sin(a), 120 - 112 * Math.cos(a), 160 + 116 * Math.sin(a), 120 - 116 * Math.cos(a), k / 60 < part ? A : '#4a4a52', 2); }
  screen.ring(160, 120, 104, LOW, 16); screen.arc(160, 120, 104, 16, 0, Math.max(1, 360 * dial), state === 'pause' ? SOFT : A, true); a = dial * 6.283; screen.circle(160 + 96 * Math.sin(a), 120 - 96 * Math.cos(a), 11 + 3 * hop, 'white');
  s = state === 'set' ? String(minutes) : count(left); screen.text(s, 160, 112, state === 'set' ? 96 : 56, 'white', 'middle');
  screen.text(state === 'set' ? 'minutes' : state === 'pause' ? 'Paused' : 'Focus', 160, 164, 18, SOFT, 'middle');
  for (k = 0; k < Math.min(6, done.n); k++) screen.circle(160 + (k - (Math.min(6, done.n) - 1) / 2) * 13, 62, 4, A);
}
function call() {
  var m = live(), n = next(), g = 0.5 + 0.5 * Math.sin(t / 420), on = m && !muted, c = on ? RED : '#26262b', k, h, p = spring(age / 450), w = 288 * p;
  if (on) for (k = 3; k; k--) screen.box(160 - w / 2 - k * 5, 22 - k * 5, w + k * 10, 104 + k * 10, screen.mix('black', RED, (0.32 - k * 0.08) * (0.5 + g * 0.5)), 24 + k * 5);
  screen.box(160 - w / 2, 22, w, 104, c, 24); screen.frame(160 - w / 2 + 5, 27, Math.max(1, w - 10), 94, on ? '#ff8a80' : '#3a3a42', 20, 2);
  if (p > 0.7) screen.text(m ? muted ? 'MUTED' : 'ON AIR' : 'OFF AIR', 160, 74, 56, on ? 'white' : SOFT, 'middle');
  screen.circle(44, 178, 26 + 3 * hop, muted ? CARD : A); screen.icon(muted ? 'mic-off' : 'mic', 44, 178, 32, muted ? RED : 'black');
  if (wave > 0) for (k = 0; k < 9; k++) screen.box(88 + k * 24, 170, 16, 16, k < bars ? A : LOW, 5);
  else if (m) { screen.text(String(Math.ceil(ends(m) / 60)), 88, 146, 56, 'white'); k = 98 + screen.width(String(Math.ceil(ends(m) / 60)), 56); screen.text('min left', k, 158, 18, 'white'); screen.text(cut(m.title, 300 - k, 18), k, 180, 18, SOFT); }
  else { screen.text(n ? 'Next in ' + count(starts(n)) : why.Calendar ? 'Calendar: ' + say(why.Calendar) : 'No meetings', 88, 154, 24, 'white'); if (n) screen.text(cut(n.title, 210, 18), 88, 184, 18, SOFT); }
  for (k = 0; k < 30; k++) { h = on ? 3 + 11 * Math.abs(Math.sin(t / 170 + k * 1.7) * Math.sin(t / 430 + k)) : 2; screen.box(16 + k * 9.7, 226 - h / 2, 5, h, on ? A : LOW, 2); }
}

app({
  name: 'Command Center',
  setup: [
    { id: 'city', type: 'place', label: 'Your city' },
    { id: 'calendar', type: 'link', label: 'Your Google Calendar', url: 'https://calendar.google.com/calendar/u/0/r/settings', steps: ['Open Google Calendar on a computer, then Settings.', 'On the left, click your own calendar.', 'Scroll to "Secret address in iCal format" and copy it.', 'Paste it here.'] },
    { id: 'computer', type: 'choice', label: 'Your computer', options: ['Mac', 'Windows'], start: 'Mac' }
  ],
  start: function () { if (done.d !== today()) done = { d: today(), n: 0 }; load(0); },
  key: function (n) { go(page === n ? 0 : n); },
  turn: function (d) {
    hop = 1;
    if (page === 1 && meets) at = Math.max(0, Math.min(Math.min(5, meets.length) - 1, at + d));
    if (page === 2) { item = (item + d + 7) % 7; age = 0; side = d; story(); if (item > 4) coins[item - 5].shown = coins[item - 5].now * 0.96; }
    if (page === 3 && state === 'set') { minutes = Math.max(5, Math.min(60, minutes + d * 5)); store.set('minutes', minutes); }
    if (page === 4) { keys.media(d > 0 ? 'volumeup' : 'volumedown'); wave = 1; bars = Math.max(1, Math.min(9, (bars || 5) + d)); }
  },
  press: function () {
    hop = 1;
    if (page === 0) go(1); else if (page === 1) at = 0; else if (page === 2) this.turn(1);
    else if (page === 3) { if (state === 'set') { left = minutes * 60; state = 'run'; } else state = state === 'run' ? 'pause' : state === 'pause' ? 'run' : 'set'; }
    else { muted = !muted; keys.send(MAC ? 'cmd+d' : 'ctrl+d'); }
  },
  tick: function (ms) {
    var k, n = next(), g = Math.min(1, ms / 110); t += ms; age += ms; hop = Math.max(0, hop - ms / 260); wave = Math.max(0, wave - ms / 1400); bannerFor = Math.max(0, bannerFor - ms); side *= Math.exp(-ms / 90);
    pos += (at - pos) * g; for (k = 0; k < 2; k++) coins[k].shown += (coins[k].now - coins[k].shown) * Math.min(1, ms / 220);
    if (n && starts(n) < 300 && told !== n.title + n.clock) { told = n.title + n.clock; bannerFor = 12000; }
    if (state === 'run') {
      left -= ms / 1000;
      if (left <= 0) { state = 'done'; party = 0; if (done.d !== today()) done = { d: today(), n: 0 }; done.n++; store.set('done', done); if (page !== 3) go(3); }
    }
    if (state === 'done') party += ms;
    dial += ((state === 'set' ? minutes / 60 : clamp(left / minutes / 60)) - dial) * Math.min(1, ms / 130);
  },
  draw: function () {
    var k, p, s = '', n; screen.clear();
    [home, day, world, focus, call][page]();
    for (k in why) if (why[k] && (page === 1 || page === 4 ? k === 'Calendar' && meets : page === 2 ? k === 'News' && news && item < 5 || item > 4 && k === coins[item - 5].name && coins[item - 5].now : page === 0)) s = k + ': ' + say(why[k]);
    if (s && page !== 3 && age % 8000 > 1500) { p = screen.width(s, 14) + 20; screen.box(160 - p / 2, 0, p, 20, '#3a1c08', 10); screen.text(s, 160, 10, 14, A, 'middle'); }
    if (bannerFor > 0 && (n = next())) { p = spring((12000 - bannerFor) / 450) * clamp(bannerFor / 250); k = -70 * (1 - p); screen.box(8, 8 + k, 304, 58, A, 20); screen.icon('bell', 40, 37 + k + 3 * Math.sin(t / 80) * clamp(bannerFor / 12000), 32, 'black'); screen.text(cut(n.title, 160, 18), 66, 17 + k, 18, 'black'); screen.text('starts soon', 66, 38 + k, 14, 'black'); screen.text(count(starts(n)), 298, 21 + k, 32, 'black', 'right'); }
  }
});
