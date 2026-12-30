var Y = '#ffc52e', BACK = '#050505', CELL = '#1c1c1e', LIT = '#2d2c28', SOFT = '#9a8a5c', LOW = '#3b3420', ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
var towns = [setup.get('first', { name: 'Tokyo', lat: 35.68, lon: 139.69 }), setup.get('second', { name: 'New York', lat: 40.71, lon: -74.01 }), setup.get('third', { name: 'Lisbon', lat: 38.72, lon: -9.14 })];
var wx = [null, null, null], fresh = [0, 0, 0], whyWx = '', whyFx = '', seen = '', fx = null, step = 0, page = 1, sel = store.get('city', 0), amount = store.get('amount', 50), swap = store.get('swap', false), packed = store.get('packed', [0, 0, 0, 0, 0, 0]), fix = store.get('money', {});
var age = 0, t = 0, hop = 0, at = 0, pos = 0, cash = 0, flown = 0, list = false, slide = 0, pick = 0, tick0 = 0, job = 0, sent = store.get('trip', null), i;
var THINGS = [['Passport', 'book'], ['Charger', 'plug'], ['Headphones', 'headphones'], ['Sunglasses', 'sun'], ['Camera', 'camera'], ['Good shoes', 'walk']];
// Roughly where each currency is used: south, north, west, east. The first one that fits counts.
var ZONES = 'SGD,1.1,1.5,103.5,104.2;HKD,22.1,22.6,113.8,114.5;JPY,26,46,129.8,146;KRW,33,38.7,125,129.7;EUR,51.3,55.2,-10.7,-6;GBP,49.8,61,-8.3,1.8;ISK,63,67,-25,-13;CHF,45.8,47.8,6,9.7;DKK,54.6,57.8,8,12.7;NOK,58.9,71.3,4.5,11.5;SEK,55.3,69,11,19.5;CZK,48.8,51,12.2,18.6;PLN,49.2,54.9,14.3,23.8;HUF,45.8,48.4,17.3,22.5;RON,43.7,48.2,22.6,29.7;TRY,36,42,26.5,44.5;ILS,29.4,33.3,34.2,35.7;EUR,34.5,70,-10,30;INR,7,33,68,89;THB,5.7,20.4,97.4,105.6;MYR,0.9,7.3,99.6,119.2;PHP,5,19.5,117,127;IDR,-11,5.9,95,141;CNY,18,53,74,128;AUD,-44,-10,113,154;NZD,-47.5,-34,166,179;ZAR,-35,-22,16.4,33;BRL,-33.7,5,-73,-34.7;MXN,14.5,32.6,-117.2,-86.6;CAD,49,70,-141,-52;CAD,43.4,49,-83,-74.5;CAD,45,49,-74.5,-60';
var CODES = 'EUR USD JPY GBP CHF SEK NOK DKK ISK PLN CZK HUF RON TRY ILS CAD MXN BRL AUD NZD ZAR SGD HKD CNY KRW THB MYR IDR PHP INR'.split(' ');
var HINT = [[17, 'clearsky_day'], [4, 'partlycloudy_day'], [16, 'rain']];

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function ease(v) { v = 1 - clamp(v); return 1 - v * v * v; }
function has(s, w) { return String(s).indexOf(w) >= 0; }
function two(n) { return (n < 10 ? '0' : '') + n; }
function comma(n) { n = String(n); var a = n.split('.'), s = a[0]; return (s.length > 3 ? comma(s.slice(0, -3)) + ',' + s.slice(-3) : s) + (a[1] ? '.' + a[1] : ''); }
function say(e) { return e === 'setup' ? 'Not connected' : e === 'offline' ? 'No Wi-Fi' : e === 'busy' ? 'Too busy' : 'No answer'; }
function icon(s) { return has(s, 'thunder') ? 'lightning' : has(s, 'snow') || has(s, 'sleet') ? 'snow' : has(s, 'rain') ? 'rain' : has(s, 'fog') ? 'waves' : has(s, 'cloud') ? 'cloud' : has(s, 'night') ? 'moon' : 'sun'; }
function words(s) { return has(s, 'thunder') ? 'Thunder' : has(s, 'snow') || has(s, 'sleet') ? 'Snow' : has(s, 'rain') ? 'Rain' : has(s, 'fog') ? 'Fog' : has(s, 'partly') || has(s, 'fair') ? 'Some clouds' : has(s, 'cloudy') ? 'Cloudy' : has(s, 'night') ? 'Clear' : 'Sunny'; }
var known = [0, 0, 0];
function money(k) { if (!known[k]) known[k] = fix[towns[k].name] || zone(k); return known[k]; }
function zone(k) { for (var j = 0, z, c = towns[k], all = ZONES.split(';'); j < all.length; j++) { z = all[j].split(','); if (c.lat >= +z[1] && c.lat <= +z[2] && c.lon >= +z[3] && c.lon <= +z[4]) return z[0]; } return 'USD'; }
function rate() { var c = money(sel); return c === 'EUR' ? 1 : fx && fx[c] ? fx[c] : 0; }
// Days since the start of the year 0, so two dates can be counted apart.
function serial(d, m, y) { if (m < 3) { y--; m += 12; } return 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + Math.floor((153 * (m - 3) + 2) / 5) + d; }
function days() {
  var c = time.clock(), p = String(setup.get('date', '')).match(/\d+/g), a; if (!c) return null; a = serial(c.day, c.month, c.year);
  if (!p || p.length < 3) return setup.has('date') ? null : 23;   // the preview, before a date is filled in
  p = p[0].length > 2 ? serial(+p[2], +p[1], +p[0]) : serial(+p[0], +p[1], +p[2] < 100 ? +p[2] + 2000 : +p[2]); return p - a;
}
// How far the plane is: counted from the day this trip was filled in.
function way(d) { var key = setup.get('date', '-'); if (d === null) return 0; if (key === '-') return 0.62; if (!sent || sent.k !== key) { sent = { k: key, n: Math.max(1, d) }; store.set('trip', sent); } return clamp(1 - d / sent.n); }

// Only the money of these three towns. Asked again when the person picks another one.
function rates() {
  var k, c, list = [], pick = {}, sample = {}; for (k = 0; k < 3; k++) { c = money(k); if (c !== 'EUR' && !pick[c]) { list.push(c); pick[c] = 'rates.' + c; sample[c] = c === 'JPY' ? 183.4 : c === 'USD' ? 1.1742 : c === 'GBP' ? 0.8715 : 1.5; } }
  net.stop(job); job = 0; if (list.length) job = net.get('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=' + list.join(','), { every: 3600, pick: pick, sample: sample }, function (d, e) { if (d) fx = d; whyFx = e; });
}

// One question at a time: each answer starts the next.
function load(n) {
  if (n !== step) return; step++;
  if (n === 3) { rates(); return; }
  for (var k = 0, o = []; k < 12; k++) o.push({ temp: HINT[n][0] + Math.round(4 * Math.sin((k + 1) / 2.4)), sky: k < 4 ? HINT[n][1] : ['partlycloudy_day', 'rain', 'rain', 'cloudy', 'partlycloudy_night', 'clearsky_night', 'clearsky_night', 'clearsky_night'][k - 4] });
  var where = ['first', 'second', 'third'][n];
  net.get('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={' + where + '.lat}&lon={' + where + '.lon}', { every: 1800, list: 'properties.timeseries', take: 12, pick: { temp: 'data.instant.details.air_temperature', sky: 'data.next_1_hours.summary.symbol_code' }, sample: o },
    function (d, e) { if (d) { wx[n] = d; fresh[n] = age; var c = time.clock(); seen = c ? c.hour + ':' + two(c.minute) : ''; } whyWx = e; load(n + 1); });
}

// One letter on the board. since: ms since this row started to turn. It runs through other letters and then falls into place.
function flap(ch, x, y, w, h, size, since, wait, me) {
  var turning = since < wait, f = (since / 70) % 1, c = turning && since > 0 ? ABC.charAt((Math.floor(since / 70) * 7 + Math.floor(x) + Math.floor(y)) % 36) : since > 0 ? ch : '', land = clamp((since - wait) / 160);
  screen.box(x, y, w, h, me ? LIT : CELL, 3); if (c && c !== ' ') screen.text(c, x + w / 2, y + h / 2, size, turning ? SOFT : land < 1 ? 'white' : Y, 'middle');
  if (turning && since > 0) { screen.box(x, y + h * f * 0.8, w, h * 0.2, '#46443c'); }
  screen.box(x, y + h / 2 - 0.5, w, 1, 'black');
}
function board() {
  var r, k, y, s, d, n, me, since, x; screen.icon('plane', 28 + 5 * Math.sin(t / 600), 24, 24, Y); screen.text('Departures', 48, 14, 18, Y);
  k = time.clock(); if (k) screen.text(k.hour + ':' + two(k.minute), 305, 14, 18, Y, 'right');
  for (r = 0; r < 3; r++) {
    y = 48 + r * 63; me = r === sel; s = String(towns[r].name).toUpperCase().slice(0, 9); d = wx[r]; since = age - r * 130;
    if (me) { screen.box(0, y - 7, 320, 58, '#12110d'); screen.box(0, y - 7, 5 + 3 * hop, 58, Y); }
    for (k = 0; k < 9; k++) flap(s.charAt(k) || ' ', 14 + k * 20.5, y, 19, 44, 24, since, 160 + k * 55, me);
    n = d ? String(Math.round(d[0].temp)) : whyWx ? '-' : ''; while (n.length < 3) n = ' ' + n; x = Math.min(since, age - fresh[r]); if (!d && !whyWx) x = Math.min(x, 100 + age % 600);
    for (k = 0; k < 3; k++) flap(n.charAt(k), 205 + k * 20.5, y, 19, 44, 24, x, d || whyWx ? 520 + k * 60 : 9999, me);
    screen.box(272, y, 34, 44, me ? LIT : CELL, 3); if (d && x > 760) screen.icon(icon(d[0].sky), 289, y + 22 + (me ? 2 * Math.sin(t / 300) : 0), 28 * spring((x - 760) / 300), Y); screen.box(272, y + 21.5, 34, 1, 'black');
  }
}
function cloud(x, y, s, c) { screen.circle(x, y, 13 * s, c); screen.circle(x + 18 * s, y - 7 * s, 18 * s, c); screen.circle(x + 38 * s, y, 12 * s, c); screen.box(x, y, 38 * s, 13 * s, c, 6 * s); }
function city() {
  var d = wx[sel], h = d && d[at], s = h ? h.sky : 'cloudy', night = has(s, 'night'), wet = has(s, 'rain') || has(s, 'thunder'), snow = has(s, 'snow') || has(s, 'sleet'), k, x, y, w, p = spring(age / 420), top = night ? '#06070f' : wet || snow ? '#15191f' : '#2a1a05', low = night ? '#1b1c33' : wet || snow ? '#39424e' : '#c4660f';
  screen.clear(); screen.box(0, 0, 1, 1, Y); screen.box(0, 0, 1, 1, 'white'); screen.fade(0, 0, 320, 190, top, low);
  if (night) for (k = 0; k < 22; k++) screen.circle((k * 83) % 320, (k * 47) % 120, 1 + 0.5 * Math.sin(t / 400 + k), '#8f90b8');
  if (!wet && !snow) { y = 74 + (1 - p) * 90; if (night) { screen.circle(246, y, 27, '#f3e6bd'); screen.circle(257, y - 7, 24, '#0d0e1b'); } else { for (k = 3; k; k--) screen.circle(246, y, 30 + k * 11 + 3 * Math.sin(t / 500), screen.mix('#5a330a', Y, 0.34 - k * 0.09)); screen.circle(246, y, 30, Y); } }
  if (!has(s, 'clear')) for (k = 0; k < 3; k++) cloud(((k * 130 + t / (40 + k * 14)) % 400) - 60, 56 + k * 19, 1.1 - k * 0.2, wet ? '#5b6571' : night ? '#34364f' : '#e6b271');
  // the skyline, different for every town
  for (k = 0; k < 17; k++) { w = (k * 37 + Math.round(towns[sel].lat * 7) + sel * 11) % 53; y = 190 - (18 + w * 0.95) * ease(age / 450 - k * 0.02); x = k * 19 - 2; screen.box(x, y, 18, 200 - y, k % 2 ? '#0c0b0a' : '#14120f'); if (w > 42) screen.line(x + 9, y, x + 9, y - 14, '#14120f', 2.5); for (w = y + 7; w < 180; w += 11) { if ((k * 3 + Math.round(w - y)) % 5 < 3) screen.box(x + 4, w, 3, 4, '#d99a2b'); if ((k + Math.round(w - y)) % 4 < 2) screen.box(x + 11, w, 3, 4, '#8a6420'); } }
  if (wet || snow) for (k = 0; k < 34; k++) { x = (k * 97 + (snow ? 10 * Math.sin(t / 500 + k) : 0)) % 326; y = (k * 53 + t * (snow ? 0.05 : 0.32 + k % 3 * 0.05)) % 196; if (snow) screen.circle(x, y, 1.5 + k % 3 * 0.6, 'white'); else screen.line(x, y, x - 3, y + 10, '#8fa0b3', 1.6); }
  x = ((t / 14 + 100) % 460) - 60; screen.icon('plane', x, 28 + 3 * Math.sin(t / 500), 20, wet ? '#8fa0b3' : 'white');
  screen.text(towns[sel].name, 16, 12, 24, Y); if (h) { k = String(Math.round(h.temp)); screen.text(k, 14 - (1 - p) * 90, 38, 96, 'white'); screen.ring(24 - (1 - p) * 90 + screen.width(k, 96), 60, 8, 'white', 4); }
  screen.box(0, 190, 320, 50, BACK); if (!h) { screen.text(whyWx ? 'MET Norway: ' + say(whyWx) : 'Looking outside', 160, 215, 18, Y, 'middle'); return; }
  for (k = 0; k < d.length; k++) { x = 16 + k * 14; y = 26 * spring(age / 420 - k * 0.05); screen.box(x, 228 - y * (0.35 + 0.65 * clamp((d[k].temp - low0(d)) / 9)), 9, y * (0.35 + 0.65 * clamp((d[k].temp - low0(d)) / 9)), k === at ? Y : LOW, 3); }
  screen.text(at ? 'In ' + at + (at > 1 ? ' hours' : ' hour') : 'Now', 304, 196, 18, Y, 'right'); screen.text(words(s), 304, 216, 14, SOFT, 'right');
}
function low0(d) { for (var k = 0, l = 99; k < d.length; k++) l = Math.min(l, d[k].temp); return l; }
function coins(s, y, size, since, c) { var x, k, w = size * 0.8, ch, all = 0; for (k = 0; k < s.length; k++) all += /[.,]/.test(s.charAt(k)) ? w * 0.42 : w + 3; if (all > 218) { size = size > 40 ? 40 : 32; w = size * 0.78; all = 0; for (k = 0; k < s.length; k++) all += /[.,]/.test(s.charAt(k)) ? w * 0.42 : w + 3; } x = 304 - all; for (k = 0; k < s.length; k++) { ch = s.charAt(k); if (/[.,]/.test(ch)) { screen.text(ch, x + w * 0.05, y + 32 - size / 2, size, c); x += w * 0.42; } else { flap(ch, x, y, w, 64, size, since, 90 + k * 45, c === Y); x += w + 3; } } }
function change() {
  var c = money(sel), r = rate(), a = swap ? c : 'EUR', b = swap ? 'EUR' : c, v = swap ? amount / (r || 1) : amount * r, s; screen.icon('coins', 28, 26, 24, Y); screen.text(towns[sel].name, 48, 15, 18, Y);
  if (!r) { screen.text(whyFx ? 'Frankfurter: ' + say(whyFx) : 'Getting the rate', 160, 120, 24, Y, 'middle'); return; }
  screen.text(c === 'EUR' ? 'Same money' : '1 EUR = ' + (r > 20 ? r.toFixed(1) : r.toFixed(3)) + ' ' + c, 304, 17, 14, SOFT, 'right');
  s = v >= 1000 ? comma(Math.round(v)) : v.toFixed(2); coins(comma(amount), 50, 56, cash + 500, 'white'); coins(s, 150, 56, cash, Y);
  screen.text(a, 16, 70, 24, 'white'); screen.text(b, 16, 170, 24, Y); s = slide * 3.14; screen.circle(160, 132, 15, LOW); screen.icon('down', 160, 132 + 3 * Math.sin(t / 250) + 8 * Math.sin(s), 20, Y); screen.line(16, 132, 138, 132, LOW, 2); screen.line(182, 132, 304, 132, LOW, 2);
}
function travel() {
  var n = days(), k, x, y, p = spring(age / 450), v, s;
  if (list) {
    for (k = 0, v = 0; k < 6; k++) v += packed[k]; if (v === 6) { screen.icon('briefcase', 160, 92 + 4 * Math.sin(t / 250), 80 * spring(tick0 / 400), Y); screen.text('All packed', 160, 170, 32, 'white', 'middle'); return; }
    for (k = 0; k < 6; k++) { p = spring(age / 380 - k * 0.12); x = 12 + (k % 2) * 154 + (1 - p) * (k % 2 ? 170 : -170); y = 10 + Math.floor(k / 2) * 76; s = packed[k]; screen.box(x, y, 142, 68, k === pick ? s ? Y : LIT : CELL, 14); if (k === pick) screen.frame(x, y, 142, 68, Y, 14, 2); v = k === pick && s ? 'black' : s ? SOFT : Y; screen.icon(s ? 'check' : THINGS[k][1], x + 28, y + 24, 28 + (k === pick ? 8 * hop : 0), v); screen.text(THINGS[k][0], x + 14, y + 43, 14, v === Y ? 'white' : v); }
    return;
  }
  s = n === null ? '?' : String(Math.max(0, n)); screen.text(towns[sel].name, 160, 26, 24, Y, 'middle');
  if (n === null) { screen.icon('calendar', 160, 90, 64, Y); screen.text(time.clock() ? 'Fill in your date' : 'One moment', 160, 142, 18, 'white', 'middle'); }
  else if (n <= 0) { screen.icon('plane', 160, 88, 80 + 5 * Math.sin(t / 250), Y); screen.text(n ? 'Hope it was great' : 'Today is the day', 160, 142, 24, 'white', 'middle'); }
  else { v = Math.round((1 - ease(age / 900)) * 60) + n; v = String(v); x = 160 - v.length * 35; for (k = 0; k < v.length; k++) flap(v.charAt(k), x + k * 70, 46, 66, 92, 96, age, 120 + k * 140, true); screen.text(n === 1 ? 'day to go' : 'days to go', 160, 154, 18, 'white', 'middle'); }
  // the flight: dots over an arc, the plane somewhere on it
  for (k = 0; k <= 20; k++) { v = k / 20; screen.circle(26 + 268 * v, 222 - 38 * Math.sin(v * 3.142), v <= flown ? 2.6 : 1.6, v <= flown ? Y : SOFT); }
  screen.circle(26, 222, 6, Y); screen.circle(294, 222, 6 + 2 * Math.sin(t / 250), Y); screen.circle(294, 222, 3, 'black'); x = 26 + 268 * flown; y = 222 - 38 * Math.sin(flown * 3.142) + Math.sin(t / 300); screen.circle(x, y, 17, BACK); screen.icon('plane', x, y, 32, 'white');
}

app({
  name: 'Departures',
  setup: [
    { id: 'first', type: 'place', label: 'First city to visit' }, { id: 'second', type: 'place', label: 'Second city' }, { id: 'third', type: 'place', label: 'Third city' },
    { id: 'date', type: 'text', label: 'Your next trip: day-month-year' }
  ],
  start: function () { load(0); },
  key: function (n) {
    list = false;
    if (n === 3 && page === 3) { known[sel] = fix[towns[sel].name] = CODES[(CODES.indexOf(money(sel)) + 1) % CODES.length]; store.set('money', fix); rates(); }   // the same key again: another currency
    page = n; age = 0; hop = 1; at = 0; cash = 0; if (n === 1) fresh = [0, 0, 0]; if (n === 4) flown = 0;
  },
  turn: function (d) {
    hop = 1;
    if (page === 1) { if (swap) { amount = Math.max(1, Math.round(amount / (rate() || 1))); swap = false; store.set('swap', false); store.set('amount', amount); } sel = (sel + d + 3) % 3; store.set('city', sel); }
    if (page === 2 && wx[sel]) at = Math.max(0, Math.min(wx[sel].length - 1, at + d));
    if (page === 3) { var r = swap ? Math.pow(10, Math.round(Math.log(rate() || 1) / 2.302585)) : 1, a = Math.round(amount / r), s = a + d * 0.1 < 20 ? 1 : a + d * 0.1 < 100 ? 5 : a + d * 0.1 < 500 ? 25 : 100; amount = Math.max(1, Math.min(9900, Math.round(a / s + d) * s)) * r; amount = Math.max(1, Math.round(amount)); cash = 0; store.set('amount', amount); }
    if (page === 4 && list) pick = (pick + d + 6) % 6;
  },
  press: function () {
    hop = 1;
    if (page === 1) this.key(2); else if (page === 2) at = 0;
    else if (page === 3) { var r = rate() || 1, v = swap ? amount / r : amount * r, z = Math.pow(10, Math.max(0, Math.floor(Math.log(v) / 2.302585) - 1)); amount = Math.max(1, Math.round(v / z) * z); swap = !swap; slide = 1; cash = 0; store.set('swap', swap); store.set('amount', amount); }
    else if (!list) { list = true; age = 0; for (var k = 0, n = 0; k < 6; k++) n += packed[k]; if (n === 6) packed = [0, 0, 0, 0, 0, 0]; }
    else { packed[pick] = packed[pick] ? 0 : 1; store.set('packed', packed); tick0 = 0; }
  },
  tick: function (ms) {
    t += ms; age += ms; cash += ms; tick0 += ms; hop = Math.max(0, hop - ms / 260); slide = Math.max(0, slide - ms / 350);
    if (page === 4 && age > 150) flown += (way(days()) - flown) * Math.min(1, ms / 260);
  },
  draw: function () {
    screen.clear(BACK); if (page === 1) board(); else if (page === 2) city(); else if (page === 3) change(); else travel();
    var s = page === 3 ? whyFx && fx ? 'Frankfurter: ' + say(whyFx) : '' : page < 3 && whyWx && seen ? 'MET Norway: ' + say(whyWx) + ', from ' + seen : ''; if (s) { var w = screen.width(s, 14) + 20; screen.box(160 - w / 2, 0, w, 20, LOW, 10); screen.text(s, 160, 10, 14, Y, 'middle'); }
  }
});
