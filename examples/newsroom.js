var RED = '#f0142f', BACK = '#04103a', DEEP = '#020822', CARD = '#0d2160', SOFT = '#9fb4e6', LINE = '#1b3a8c', UP = '#38e08f', DOWN = '#ff6b78', SURE = ['white', RED, CARD, SOFT, LINE, UP, DOWN, '#ffd54a', '#c9d8f5', DEEP];
var city = setup.get('city', { name: 'Amsterdam', lat: 52.37, lon: 4.9 });
var page = store.get('page', 1), age = 0, t = 0, step = 0, hop = 0, roll = 60, why = { BBC: '', Calendar: '', Coinbase: '', Frankfurter: '', 'MET Norway': '' }, seen = {};
var news = null, item = 0, lines = [], more = [], size = 32, total = 0, typed = 0, panel = 0, open = false;
var hours = null, at = 0, pos = 0, least = 0, most = 1, meets = null, got = 0, big = -1, zoom = 0, shownBig = 0, beat = 0, beatAt = -1;
var rate = [{ name: 'Bitcoin', icon: 'coin', now: 0, was: 0, shown: 0 }, { name: 'Ethereum', icon: 'diamond', now: 0, was: 0, shown: 0 }, { name: 'Euro in dollars', icon: 'coins', now: 0, was: 0, shown: 0 }, { name: 'Euro in pounds', icon: 'coins', now: 0, was: 0, shown: 0 }];

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function ease(v) { v = 1 - clamp(v); return 1 - v * v * v; }
function two(n) { return (n < 10 ? '0' : '') + n; }
function comma(n) { n = String(Math.round(n)); return n.length > 3 ? comma(n.slice(0, -3)) + ',' + n.slice(-3) : n; }
function price(k, v) { return k > 1 ? v.toFixed(4) : comma(v); }
function cut(s, w, z) { s = String(s || ''); if (screen.width(s, z) <= w) return s; while (s.length > 1 && screen.width(s + '...', z) > w) s = s.slice(0, -1); return s + '...'; }
function wrap(s, w, z) { var o = [], a = '', p = String(s || '').split(' '), k; for (k = 0; k < p.length; k++) { if (a && screen.width(a + ' ' + p[k], z) > w) { o.push(a); a = ''; } a += (a ? ' ' : '') + p[k]; } o.push(a); return o; }
function has(s, w) { return String(s).indexOf(w) >= 0; }
function say(e) { return e === 'setup' ? 'not connected' : e === 'key' ? 'link refused' : e === 'offline' ? 'no Wi-Fi' : e === 'busy' ? 'too busy' : 'no answer'; }
function starts(m) { return m['in'] - (time.ms() - got) / 1000; }
function ends(m) { return m.left - (time.ms() - got) / 1000; }
function next() { for (var k = 0; meets && k < meets.length; k++) if (!meets[k].allDay && starts(meets[k]) > 0) return meets[k]; return null; }
function live() { for (var k = 0; meets && k < meets.length; k++) if (!meets[k].allDay && starts(meets[k]) <= 0 && ends(meets[k]) > 0) return meets[k]; return null; }
function note(name, d, e) { why[name] = e === 'empty' ? '' : e; var c = time.clock(); if (d && c) seen[name] = c.hour + ':' + two(c.minute); }
function story() {
  if (!news) return; typed = 0; size = 32; lines = wrap(news[item].title, 286, 32); if (lines.length > 4) { size = 24; lines = wrap(news[item].title, 286, 24).slice(0, 5); }
  total = lines.join('').length; more = wrap(news[item].text || 'No more text with this story.', 264, 18).slice(0, 6);
}

// One source at a time: each answer starts the next question.
function load(n) {
  if (n !== step) return; step++;
  if (n === 0) net.get('https://feeds.bbci.co.uk/news/world/rss.xml', {
    as: 'feed', every: 300, take: 5,
    sample: [{ title: 'Example: Leaders agree on a plan for cleaner oceans', text: 'This is example news. More than a hundred countries sign up after two weeks of talks.', day: 'Today', clock: '13:40' }, { title: 'Example: New species found deep in the Pacific', text: 'This is example news. The discovery was made during a month at sea.', day: 'Today', clock: '12:15' }, { title: 'Example: Night trains return to eleven cities', text: 'This is example news. The first one leaves on Friday evening.', day: 'Today', clock: '11:02' }, { title: 'Example: A bridge of paper holds ten people', text: 'This is example news. Students worked on it for a year.', day: 'Today', clock: '09:30' }, { title: 'Example: Quietest town in the world looks for a mayor', text: 'This is example news. Singers need not apply.', day: 'Today', clock: '08:05' }]
  }, function (d, e) { if (d) { var old = news && news[item] && news[item].title; news = d; item = Math.min(item, d.length - 1); if (old !== d[item].title) story(); } note('BBC', d, e); load(1); });
  if (n === 1) {
    for (var k = 0, o = []; k < 12; k++) o.push({ hour: (14 + k) % 24, temp: Math.round(8 + 4 * Math.cos((k - 2) / 2.6)), wind: 4 + k % 3, sky: ['partlycloudy_day', 'partlycloudy_day', 'clearsky_day', 'rain', 'rain', 'cloudy', 'partlycloudy_night', 'clearsky_night', 'clearsky_night', 'clearsky_night', 'cloudy', 'snow'][k], rain: k === 3 || k === 4 ? 1.8 : 0 });
    net.get('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={city.lat}&lon={city.lon}', {
      every: 1800, list: 'properties.timeseries', take: 12, pick: { hour: 'time|hour', temp: 'data.instant.details.air_temperature', wind: 'data.instant.details.wind_speed', sky: 'data.next_1_hours.summary.symbol_code', rain: 'data.next_1_hours.details.precipitation_amount' }, sample: o
    }, function (d, e) { if (d) { hours = d; at = Math.min(at, d.length - 1); least = 99; most = -99; for (var k = 0; k < d.length; k++) { least = Math.min(least, d[k].temp); most = Math.max(most, d[k].temp + 0.1); } } note('MET Norway', d, e); load(2); });
  }
  if (n === 2) net.get('{calendar}', {
    as: 'calendar', every: 300, take: 4, sample: [{ title: 'Morning show', allDay: false, day: 'Today', clock: '14:30', end: '15:00', 'in': 8, left: 1810 }, { title: 'Design review', allDay: false, day: 'Today', clock: '16:00', end: '16:45', 'in': 5400, left: 8100 }]
  }, function (d, e) { if (d || e === 'empty') { meets = d || []; got = time.ms(); } note('Calendar', d, e); load(3); });
  if (n === 3 || n === 4) net.get('https://api.exchange.coinbase.com/products/' + (n === 3 ? 'BTC' : 'ETH') + '-EUR/stats', {
    every: 60, pick: { last: 'last|number', open: 'open|number' }, sample: n === 3 ? { last: 74210, open: 72480 } : { last: 2318, open: 2345 }
  }, function (d, e) { if (d && d.last) set(rate[n - 3], d.last, d.open || d.last); note('Coinbase', d, e); load(n + 1); });
  if (n === 5) net.get('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP', {
    every: 3600, pick: { date: 'date', usd: 'rates.USD', gbp: 'rates.GBP' }, sample: { date: '2026-12-30', usd: 1.1742, gbp: 0.8715 }
  }, function (d, e) {
    if (d && d.usd) {   // the site gives one rate a day, so the rate of the day before is remembered here
      var f = store.get('fx', null); if (!f) f = { d: d.date, u: d.usd, g: d.gbp, a: d.usd, b: d.gbp }; else if (f.d !== d.date) f = { d: d.date, u: d.usd, g: d.gbp, a: f.u, b: f.g };
      if (!setup.has('calendar')) { f.a = 1.1708; f.b = 0.8731; } else store.set('fx', f);
      set(rate[2], d.usd, f.a); set(rate[3], d.gbp, f.b);
    }
    note('Frankfurter', d, e);
  });
}
function set(r, now, was) { if (!r.shown) r.shown = now * 0.95; r.now = now; r.was = was; }
function go(n) { page = n; store.set('page', n); age = 0; open = false; panel = 0; if (n === 1) typed = 0; if (n === 3) { big = -1; zoom = 0; } if (n === 2) { at = 0; pos = 0; } }

function globe(x, y, r, c1, c2) { for (var k = 0, h, w, a, z; k < 90; k++) { h = (k + 0.5) / 47.4 - 0.95; w = Math.sqrt(1 - h * h); a = k * 2.399963 + t / 2600; z = Math.cos(a) * w; if (z > -0.25) screen.circle(x + Math.sin(a) * w * r, y + h * r, 1.2 + z * 1.6, z > 0.4 ? c1 : c2); } screen.ring(x, y, r + 5, c2, 2); }
function headlines() {
  var k, n = typed, s, p = spring(age / 380), y = 58;
  globe(246, 116, 96, '#2a55b8', '#12296b');
  screen.box(14 - (1 - p) * 90, 12, 72, 28, RED, 6); screen.circle(29 - (1 - p) * 90, 26, 4 + Math.sin(t / 220), 'white'); screen.text('LIVE', 39 - (1 - p) * 90, 16, 18, 'white');
  if (!news) { screen.text(why.BBC ? 'BBC: ' + say(why.BBC) : 'Calling the newsroom', 16, 96, 24, 'white'); return; }
  screen.text('BBC World', 96, 16, 18, 'white'); screen.text((news[item].day === 'Today' ? '' : news[item].day + ' ') + news[item].clock, 306, 16, 18, SOFT, 'right');
  for (k = 0; k < lines.length; k++) {
    s = lines[k]; if (n <= 0) break; if (n < s.length) { s = s.slice(0, Math.floor(n)); screen.box(18 + screen.width(s, size), y + k * (size + 5) + 5, 4, size - 8, RED); }
    screen.text(s, 16, y + k * (size + 5), size, 'white'); n -= lines[k].length;
  }
  for (k = 0; k < news.length; k++) screen.box(16 + k * 22, 202, 16, 4, k === item ? RED : LINE, 2);
  if (panel > 0.02) { p = ease(panel); y = 214 - 160 * p; screen.box(0, y, 320, 170, 'white'); screen.box(0, y, 8, 170, RED); for (k = 0; k < more.length; k++) screen.text(more[k], 28, y + 16 + k * 24, 18, '#0a1540'); }
}
function cloud(x, y, s, c, low) { screen.circle(x, y + 3, 15 * s, low); screen.circle(x + 41 * s, y + 3, 14 * s, low); screen.box(x - 2, y + 3, 44 * s, 15 * s, low, 7 * s); screen.circle(x, y, 15 * s, c); screen.circle(x + 19 * s, y - 7 * s, 20 * s, c); screen.circle(x + 41 * s, y, 14 * s, c); screen.box(x - 2, y, 44 * s, 15 * s, c, 7 * s); }
function weather() {
  var k, h, x, y, px, py, s, a, wet, night, p = spring(age / 420);
  if (!hours) { cloud(130, 90 + 4 * Math.sin(t / 400), 1.4, 'white', SOFT); screen.text(why['MET Norway'] ? 'MET Norway: ' + say(why['MET Norway']) : 'Looking outside', 160, 150, 18, 'white', 'middle'); return; }
  h = hours[at]; s = h.sky; night = has(s, 'night'); wet = has(s, 'rain') || has(s, 'snow') || has(s, 'sleet');
  screen.fade(0, 0, 320, 214, night ? '#050b2e' : wet ? '#24407c' : '#1a62d6', night ? '#13256a' : wet ? '#122456' : '#0b2a80');
  // the lines of a weather map drift by, with a front of small triangles
  for (k = 0; k < 4; k++) screen.ring(238, 66, 52 + ((k * 34 + t / 90) % 136), night ? '#15286c' : wet ? '#2b4a8c' : '#2468d2', 2);
  for (k = 0; k < 9; k++) { x = ((k * 44 + t / 70) % 396) - 30; y = 122 + 9 * Math.sin(x / 46); screen.line(x, y, x + 44, 122 + 9 * Math.sin((x + 44) / 46), '#3f7bf0', 2.5); if (k % 2) screen.tri(x + 12, y, x + 28, y, x + 20, y + 10, '#3f7bf0'); else screen.circle(x + 20, y - 1, 5, RED); }
  if (has(s, 'clear') || has(s, 'fair') || has(s, 'partly')) { if (night) { screen.circle(238, 62, 30 * p, '#c9d8f5'); screen.circle(250, 54, 26 * p, '#0a1540'); } else { for (k = 0; k < 10; k++) { a = k * 0.628 + t / 1800; screen.line(238 + 40 * p * Math.sin(a), 62 + 40 * p * Math.cos(a), 238 + (50 + 3 * Math.sin(t / 260 + k * 3)) * p * Math.sin(a), 62 + (50 + 3 * Math.sin(t / 260 + k * 3)) * p * Math.cos(a), '#ffd54a', 5); } screen.circle(238, 62, 32 * p, '#ffd54a'); } }
  if (!has(s, 'clear')) { x = 5 * Math.sin(t / 900); if (wet) for (k = 0; k < 20; k++) { a = has(s, 'snow'); y = 78 + (k * 23 + t * (a ? 0.03 : 0.16)) % 56; a = 192 + (k * 37) % 98; if (has(s, 'snow')) screen.circle(a, y, 2.4, 'white'); else screen.line(a, y, a - 3, y + 10, SOFT, 2.5); } cloud(208 + x, 80, 1.5 * p, wet ? '#c9d8f5' : 'white', SOFT); if (has(s, 'thunder')) screen.icon('lightning', 240, 112, 40, '#ffd54a'); }
  k = String(Math.round(h.temp)); screen.text(k, 14 - (1 - p) * 80, 30, 96, 'white'); screen.ring(20 - (1 - p) * 80 + screen.width(k, 96) + 6, 52, 8, 'white', 4);
  screen.icon('pin', 24, 22, 20, RED); screen.text(cut(city.name, 130, 18), 38, 12, 18, 'white');
  // the next hours as a curve
  screen.fade(0, 138, 320, 76, '#0b1f66', DEEP); x = 16 + pos * 288 / (hours.length - 1);
  for (k = 0; k < hours.length; k++) { px = 16 + k * 288 / (hours.length - 1); py = 192 - 22 * (hours[k].temp - least) / (most - least) * ease(age / 500 - k * 0.04); if (hours[k].rain > 0) screen.box(px - 6, 212 - Math.min(18, 6 + hours[k].rain * 5), 12, 20, '#2f6df0', 3); if (k) screen.line(a, y, px, py, 'white', 3); a = px; y = py; if (k === at) wet = py; }
  screen.line(x, 164, x, 212, RED, 2); screen.circle(x, wet, 8 + 2 * hop, 'white'); screen.circle(x, wet, 5, RED);
  screen.text(at ? h.hour + ':00' : 'Now', 16, 143, 18, 'white'); screen.icon('wind', 148, 153, 20, SOFT); screen.text(Math.round((h.wind || 0) * 3.6) + ' km/h', 162, 143, 18, 'white'); screen.icon('umbrella', 248, 153, 20, SOFT); screen.text((h.rain || 0).toFixed(1), 262, 143, 18, 'white');
}
function tile(k, x, y, w, h, z) {
  var r = rate[k], up = r.now >= r.was, flat = r.now === r.was, c = !r.now || flat ? SOFT : up ? UP : DOWN, s, p, m;
  screen.box(x, y, w, h, CARD, 18 * (1 - z)); screen.box(x, y + 14 + 10 * z, 5, h - 28 - 20 * z, c); if (z > 0 && z < 0.8) return;
  if (z) {
    screen.icon(r.icon, 38, 40, 32, c); screen.text(r.name, 62, 26, 24, 'white'); if (!r.now) return; s = price(k, r.shown); screen.text(s, 20, 72, screen.fit(s, 280, 72), 'white');
    m = spring((zoom - 0.7) * 3.4); screen.box(20, 154, 150 * m, 42, c, 21 * m); if (m > 0.8) { screen.icon(flat ? 'minus' : up ? 'up' : 'down', 44, 175 + (up ? -3 : 3) * Math.sin(t / 180), 24, DEEP); screen.text(Math.abs((r.now / r.was - 1) * 100).toFixed(2) + '%', 62, 162, 24, DEEP); screen.text('today', 184, 166, 18, SOFT); } return;
  }
  screen.text(k < 2 ? r.name : k < 3 ? 'Dollar' : 'Pound', x + 16, y + 10, 18, SOFT); if (!r.now) { s = why[k < 2 ? 'Coinbase' : 'Frankfurter']; screen.text(s ? say(s) : '...', x + 16, y + 42, 18, 'white'); return; }
  s = price(k, r.shown); screen.text(s, x + 16, y + 33, 32, 'white'); p = 2 * Math.sin(t / 240 + k); screen.icon(flat ? 'minus' : up ? 'up' : 'down', x + 24, y + 80 + p, 20, c); screen.text(Math.abs((r.now / r.was - 1) * 100).toFixed(2) + '%', x + 38, y + 72, 14, c);
}
function markets() {
  var k, p, z = ease(zoom), x, y; for (k = 0; k < 4; k++) { p = spring(age / 400 - k * 0.2); x = 12 + (k % 2) * 154; y = 10 + (k > 1 ? 102 : 0); if (p > 0.05) tile(k, x + (1 - p) * (k % 2 ? 180 : -180), y, 142, 94, 0); }
  if (zoom > 0) { k = shownBig; x = 12 + (k % 2) * 154; y = 10 + (k > 1 ? 102 : 0); tile(k, x * (1 - z), y * (1 - z), 142 + 178 * z, 94 + 120 * z, Math.max(0.01, z)); }
}
function onAir() {
  var m = live(), n = next(), g = 0.5 + 0.5 * Math.sin(t / 380), s, k, p = 1, w;
  if (m) {
    p = spring((time.ms() - got - m['in'] * 1000) / 420); if (starts(m) < -60) p = spring(age / 420); screen.clear(screen.mix(DEEP, RED, 0.12 + 0.06 * g));
    for (k = 0; k < 12; k++) { s = k * 0.5236 + t / 3000; screen.tri(160, 92, 160 + 260 * Math.sin(s), 92 + 260 * Math.cos(s), 160 + 260 * Math.sin(s + 0.2), 92 + 260 * Math.cos(s + 0.2), '#3a0a24'); }
    w = 280 * p; for (k = 3; k; k--) screen.box(160 - w / 2 - k * 6, 92 - 52 * p - k * 6, w + k * 12, 104 * p + k * 12, screen.mix('#2a0820', RED, (0.5 - k * 0.12) * (0.6 + 0.4 * g)), 22 + k * 6);
    screen.box(160 - w / 2, 92 - 52 * p, w, 104 * p, RED, 22); if (p > 0.7) { screen.frame(166 - w / 2, 98 - 52 * p, w - 12, 104 * p - 12, '#ff9aa6', 17, 2); screen.text('ON AIR', 160, 92, 56, 'white', 'middle'); }
    screen.text(Math.ceil(ends(m) / 60) + ' min left', 160, 180, 32, 'white', 'middle'); screen.text(cut(m.title, 280, 18), 160, 214, 18, SOFT, 'middle'); return;
  }
  if (!n) { screen.icon(meets ? 'coffee' : 'calendar', 160, 92, 72, 'white'); screen.text(meets ? 'Nothing planned' : why.Calendar ? 'Calendar: ' + say(why.Calendar) : 'Reading your day', 160, 170, 24, 'white', 'middle'); return; }
  s = Math.ceil(starts(n));
  if (s <= 10) {
    p = spring(beat / 260); k = beat / 1000; screen.ring(160, 112, 60 + k * 130, screen.mix(RED, BACK, k), 6 * (1 - k) + 1); screen.circle(160, 112, 88 * (0.7 + 0.3 * p), RED); screen.arc(160, 112, 100, 6, 0, 360 * clamp(starts(n) / 10), 'white', true);
    screen.text(s, 160, 112, p > 0.75 ? 96 : 72, 'white', 'middle'); screen.text(cut(n.title, 280, 18), 160, 226, 18, 'white', 'middle'); return;
  }
  screen.text('On air in', 160, 40, 24, SOFT, 'middle'); k = s >= 3600 ? Math.floor(s / 3600) + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60) + ':' + two(s % 60); screen.text(k, 160, 106 - (1 - spring(age / 420)) * 60, 96, 'white', 'middle'); if (s >= 3600) screen.text('hours', 160, 160, 18, SOFT, 'middle');
  screen.box(16, 182, 288, 44, CARD, 10); screen.box(16, 182, 6, 44, RED); screen.text(cut(n.title, 190, 18), 36, 193, 18, 'white'); screen.text(n.clock, 292, 193, 18, SOFT, 'right');
}
function ticker() {
  var a = hours ? cut(city.name, 160, 14) + '  ' + Math.round(hours[0].temp) + ' C' : 'Weather on its way', b = rate[0].now ? 'Bitcoin  ' + comma(rate[0].now) + ' euro' : 'Bitcoin on its way', n = next(), c = n ? 'Next  ' + n.clock + '  ' + cut(n.title, 170, 14) : meets ? 'No meetings ahead' : 'Calendar on its way';
  var x = roll, one = screen.width(a, 14) + 34, w2 = screen.width(b, 14) + 34, w3 = screen.width(c, 14) + 34; if (roll < -(one + w2 + w3)) roll += one + w2 + w3;
  screen.box(0, 214, 320, 26, DEEP); screen.box(0, 214, 320, 2, RED);
  for (x = roll; x < 320; x += one + w2 + w3) { if (x + one > 0) screen.text(a, x, 220, 14, 'white'); screen.circle(x + one - 17, 228, 3, RED); if (x + one + w2 > 0) screen.text(b, x + one, 220, 14, !rate[0].now ? SOFT : rate[0].now >= rate[0].was ? UP : DOWN); screen.circle(x + one + w2 - 17, 228, 3, RED); screen.text(c, x + one + w2, 220, 14, 'white'); screen.circle(x + one + w2 + w3 - 17, 228, 3, RED); }
}

app({
  name: 'Newsroom',
  setup: [
    { id: 'city', type: 'place', label: 'Your city' },
    { id: 'calendar', type: 'link', label: 'Your Google Calendar', url: 'https://calendar.google.com/calendar/u/0/r/settings', steps: ['Open Google Calendar on a computer, then Settings.', 'On the left, click your own calendar.', 'Scroll to "Secret address in iCal format" and copy it.', 'Paste it here.'] }
  ],
  start: function () { load(0); },
  key: function (n) { go(n); },
  turn: function (d) {
    hop = 1;
    if (page === 1 && news) { item = (item + d + news.length) % news.length; open = false; story(); }
    if (page === 2 && hours) at = Math.max(0, Math.min(hours.length - 1, at + d));
    if (page === 3) { big += d; if (big > 3) big = -1; if (big < -1) big = 3; if (big >= 0) { shownBig = big; zoom = 0; rate[big].shown = rate[big].now * 0.97; } }
  },
  press: function () { if (page === 1) { if (typed < total) typed = total; open = !open; } if (page === 2) at = 0; if (page === 3) big = -1; hop = 1; },
  tick: function (ms) {
    var k, n; t += ms; age += ms; roll -= ms * 0.05; hop = Math.max(0, hop - ms / 260); typed = Math.min(total + 1, typed + ms * 0.075); panel += ((open ? 1 : 0) - panel) * Math.min(1, ms / 90); pos += (at - pos) * Math.min(1, ms / 90);
    zoom = big >= 0 ? Math.min(1, zoom + ms / 420) : Math.max(0, zoom - ms / 260);
    for (k = 0; k < 4; k++) rate[k].shown += (rate[k].now - rate[k].shown) * Math.min(1, ms / 220);
    n = next(); beat += ms; if (n && Math.ceil(starts(n)) !== beatAt) { beatAt = Math.ceil(starts(n)); beat = 0; }
  },
  draw: function () {
    var k, s = '', p; screen.clear(); for (k = 0; k < SURE.length; k++) screen.box(0, 0, 1, 1, SURE[k]); screen.fade(0, 0, 320, 240, BACK, DEEP);
    if (page === 1) headlines(); else if (page === 2) weather(); else if (page === 3) markets(); else onAir();
    if (page < 4) ticker();
    for (k in why) if (why[k] && seen[k] && (page === 1 ? k === 'BBC' : page === 2 ? k === 'MET Norway' : page === 3 ? k === 'Coinbase' || k === 'Frankfurter' : k === 'Calendar')) s = k + ': ' + say(why[k]) + ', from ' + seen[k];
    if (s) { p = screen.width(s, 14) + 20; screen.box(160 - p / 2, 194, p, 20, RED, 10); screen.text(s, 160, 204, 14, 'white', 'middle'); }
  }
});
