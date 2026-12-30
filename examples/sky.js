var city = setup.get('city', { name: 'Amsterdam', lat: 52.37, lon: 4.9 }), hours = null, at = 0, pos = 0, shown = 0, wet = 0, white = 0, cover = 0, bolt = 0, t = 0, age = 0, problem = '', word = '', wordFor = 0, tag = 'sun', hop = 0;
var drops = [], stars = [], clouds = [], i;
for (i = 0; i < 34; i++) drops.push({ x: Math.random() * 340, y: Math.random() * 200, v: 0.24 + Math.random() * 0.14 });
for (i = 0; i < 26; i++) stars.push({ x: Math.random() * 320, y: Math.random() * 130, p: Math.random() * 6 });
for (i = 0; i < 5; i++) clouds.push({ x: i * 84 - 20, y: 34 + (i * 37) % 52, s: 0.8 + (i * 7 % 5) / 8, v: 0.004 + i * 0.0016 });
// The display holds 256 colors at once. These get their place first, so a busy sky can't take it.
var SURE = ['white', '#ffb84a', '#1b1206', '#0a1022', '#4fa8ff', '#4a5676', '#ffe27a', '#ffd76a', '#3a2b2b', '#0d1428'];
var WHAT = ['clearsky_day', 'clearsky_day', 'partlycloudy_day', 'cloudy', 'rain', 'heavyrain', 'rainandthunder', 'cloudy', 'partlycloudy_night', 'clearsky_night', 'clearsky_night', 'clearsky_night', 'clearsky_night', 'snow', 'snow', 'cloudy', 'partlycloudy_night', 'clearsky_night', 'clearsky_night', 'clearsky_day'];

function example() { for (var k = 0, o = []; k < 20; k++) o.push({ hour: (13 + k) % 24, temp: Math.round((6 + 5 * Math.cos((k - 1) / 3.6)) * 10) / 10, sky: WHAT[k], rain: k > 3 && k < 7 ? 1.4 : 0 }); return o; }
function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function has(s, w) { return String(s).indexOf(w) >= 0; }
function words(s) { return has(s, 'thunder') ? 'Thunder' : has(s, 'snow') || has(s, 'sleet') ? 'Snow' : has(s, 'rain') ? 'Rain' : has(s, 'fog') ? 'Fog' : has(s, 'partly') || has(s, 'fair') ? 'Some clouds' : has(s, 'cloudy') ? 'Cloudy' : has(s, 'night') ? 'Clear night' : 'Sunny'; }
// Half the length of the day in hours, from the season and how far north the town is.
function half() { var c = time.clock(), d = c ? (c.month - 1) * 30.4 + c.day : 80, tilt = -0.409 * Math.cos((d + 10) * 0.0172), x = -Math.tan(Math.max(-1.1, Math.min(1.1, city.lat * 0.01745))) * Math.tan(tilt); return Math.acos(Math.max(-0.95, Math.min(0.95, x))) * 3.82; }
var daylight = half();
function go(k, icon, say) { at = k; tag = icon; word = say; wordFor = 1; hop = 1; }
function clock(h) { return h + ':00'; }

function cloud(x, y, s, c, low) { screen.circle(x, y + 3, 15 * s, low); screen.circle(x + 19 * s, y - 7 * s + 3, 20 * s, low); screen.circle(x + 41 * s, y + 3, 14 * s, low); screen.circle(x, y, 15 * s, c); screen.circle(x + 19 * s, y - 7 * s, 20 * s, c); screen.circle(x + 41 * s, y, 14 * s, c); screen.box(x - 2, y, 44 * s, 15 * s, c, 7 * s); }
function hill(x, y, w, h, c) { screen.tri(x - w, y, x + w, y, x, y - h, c); }

app({
  name: 'Sky',
  setup: [{ id: 'city', type: 'place', label: 'Your city' }],
  start: function () {
    net.get('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={city.lat}&lon={city.lon}', {
      every: 1800, list: 'properties.timeseries', take: 20,
      pick: { hour: 'time|hour', temp: 'data.instant.details.air_temperature', sky: 'data.next_1_hours.summary.symbol_code', rain: 'data.next_1_hours.details.precipitation_amount' },
      sample: example()
    }, function (d, error) { if (!d) { problem = error; return; } if (!hours) { age = 0; shown = d[0].temp - 8; } problem = ''; hours = d; at = Math.min(at, d.length - 1); });
  },
  turn: function (d) { if (hours) { at = Math.max(0, Math.min(hours.length - 1, at + d)); hop = 1; } },
  press: function () { if (hours) go(0, 'clock', 'Right now'); },
  key: function (n) {
    if (!hours) return; var k, best = 0, found = -1;
    if (n === 1) { go(0, 'clock', 'Right now'); return; }
    if (n === 2) { for (k = 0; k < hours.length && found < 0; k++) if (has(hours[k].sky, 'rain') || has(hours[k].sky, 'snow') || has(hours[k].sky, 'sleet')) found = k; if (found < 0) go(at, 'umbrella', 'It stays dry'); else go(found, 'umbrella', words(hours[found].sky) + ' at ' + clock(hours[found].hour)); return; }
    for (k = 1; k < hours.length; k++) if (n === 3 ? hours[k].temp > hours[best].temp : hours[k].temp < hours[best].temp) best = k;
    go(best, n === 3 ? 'sun' : 'snow', (n === 3 ? 'Warmest at ' : 'Coldest at ') + clock(hours[best].hour));
  },
  tick: function (ms) {
    t += ms; age += ms; wordFor = Math.max(0, wordFor - ms / 2600); hop = Math.max(0, hop - ms / 300); bolt = Math.max(0, bolt - ms / 260); if (!hours) return;
    var s = hours[at].sky, g = Math.min(1, ms / 330), k, d, isWet = has(s, 'rain'), isWhite = has(s, 'snow') || has(s, 'sleet');
    pos += (at - pos) * Math.min(1, ms / 260); shown += (hours[at].temp - shown) * Math.min(1, ms / 260);
    wet += ((isWet ? has(s, 'heavy') || has(s, 'thunder') ? 1 : 0.6 : 0) - wet) * g; white += ((isWhite ? 1 : 0) - white) * g;
    cover += ((isWet || isWhite || has(s, 'cloudy') && !has(s, 'partly') || has(s, 'fog') ? 1 : has(s, 'partly') || has(s, 'fair') ? 0.45 : 0.08) - cover) * g;
    if (has(s, 'thunder') && Math.random() < ms / 1500) bolt = 1;
    for (k = 0; k < drops.length; k++) { d = drops[k]; d.y += d.v * ms * (white > wet ? 0.16 : 1); d.x -= (white > wet ? Math.sin(t / 500 + k) * 0.02 : 0.05) * ms; if (d.y > 206) { d.y = -10; d.x = Math.random() * 350; } }
    for (k = 0; k < clouds.length; k++) { clouds[k].x += clouds[k].v * ms; if (clouds[k].x > 345) clouds[k].x = -75; }
  },
  draw: function () {
    if (!hours) { screen.fade(0, 0, 320, 240, '#27406e', '#0a1226'); cloud(110 + 6 * Math.sin(t / 500), 96, 1.6, 'white', '#9fb6dc'); screen.text(problem ? 'No connection' : 'Looking outside', 160, 170, 24, 'white', 'middle'); return; }
    var a = hours[Math.floor(pos)], b = hours[Math.min(hours.length - 1, Math.floor(pos) + 1)], h = a.hour + ((b.hour - a.hour + 24) % 24) * (pos - Math.floor(pos)), k, d, x, y;
    var high = daylight - Math.abs((h + 23.4) % 24 - 12), day = clamp(high / 1.6 + 0.5), glow = clamp(1 - Math.abs(high) / 1.7) * (1 - cover * 0.6);   // high: hours until or since the sun is on the horizon
    var top = screen.mix(screen.mix('#060a24', '#2c86ea', day), '#4b2f7d', glow * 0.7), low = screen.mix(screen.mix('#1b2456', '#a5daff', day), '#ff8a5c', glow);
    top = screen.mix(top, day > 0.5 ? '#5a6b83' : '#141a2c', cover * 0.75); low = screen.mix(low, day > 0.5 ? '#93a3b8' : '#27304a', cover * 0.75);
    if (bolt > 0) { top = screen.mix(top, '#e6e0ff', bolt * 0.8); low = screen.mix(low, 'white', bolt * 0.7); }
    screen.clear(); for (k = 0; k < SURE.length; k++) screen.box(0, 0, 1, 1, SURE[k]);
    screen.fade(0, 0, 320, 206, top, low);
    if (day < 0.6 && cover < 0.8) for (k = 0; k < stars.length; k++) screen.circle(stars[k].x, stars[k].y, 1, screen.mix(top, 'white', (0.45 + 0.25 * Math.round(1 + Math.sin(t / 900 + stars[k].p))) * (1 - day) * (1 - cover)));
    // The sun and the moon take turns on one big circle behind the hills.
    var turn = 1.571 * Math.max(-1, Math.min(1, high > 0 ? ((h + 23.4) % 24 - 12) / daylight : 0)); x = 214 + 86 * Math.sin(turn); y = high > -1 ? 190 - 132 * Math.sin(clamp((high + 1) / 5) * 1.571) : 260;
    if (high > -1) { for (k = cover > 0.6 ? 0 : 3; k; k--) screen.circle(x, y, 20 + k * 9 + 2 * Math.sin(t / 600 + k), screen.mix(top, '#ffdf8a', (0.34 - k * 0.08) * (1 - cover))); screen.circle(x, y, 21, screen.mix(screen.mix('#ffe27a', '#ff9d5c', glow), low, cover * 0.7)); }
    if (high < -1) { y = 60 + 130 * clamp(1 + (high + 1) / 2); screen.circle(236, y, 30, screen.mix(top, '#f4ecd0', 0.12)); screen.circle(236, y, 21, screen.mix('#f4ecd0', top, cover * 0.6)); screen.circle(229, y - 5, 5, screen.mix('#d6cdae', top, cover * 0.6)); screen.circle(243, y + 7, 3.5, screen.mix('#d6cdae', top, cover * 0.6)); }
    if (bolt > 0.35) { screen.line(196, 62, 184, 98, '#fff6c8', 4); screen.line(184, 98, 200, 102, '#fff6c8', 4); screen.line(200, 102, 186, 146, '#fff6c8', 3); }
    d = screen.mix(screen.mix('#5a6890', 'white', 0.25 + day * 0.75), top, 0.12 + (1 - day) * 0.25);
    if (white > 0.1) d = screen.mix(d, '#8d97ad', white * 0.7);
    if (wet > 0.3) d = screen.mix(d, '#46536b', wet * 0.6);
    for (k = 0; k < clouds.length; k++) if (cover > k / 5) cloud(clouds[k].x, clouds[k].y - 70 * (1 - clamp((cover - k / 5) * 5)), clouds[k].s, d, screen.mix(d, top, 0.3));
    // Hills, a house and trees. Snow makes them white, night switches the light on.
    var far = screen.mix(screen.mix('#1c2850', '#6f9cc4', day), '#a45a7c', glow * 0.5), near = screen.mix(screen.mix('#0d1a2c', '#3f9a63', day), '#54406a', glow * 0.4);
    far = screen.mix(far, 'white', white * (0.25 + day * 0.3)); near = screen.mix(near, 'white', white * (0.4 + day * 0.35));
    hill(40, 206, 90, 62, far); hill(130, 206, 100, 46, far); hill(262, 206, 110, 70, far);
    screen.circle(70, 330, 150, near); screen.circle(270, 350, 164, near);
    for (k = 0; k < 4; k++) { x = [22, 44, 284, 304][k]; screen.box(x - 2, 186, 4, 12, '#3a2b2b'); screen.tri(x - 11, 190, x + 11, 190, x + Math.sin(t / 700 + k) * (1 + wet), 158, screen.mix(near, white > 0.4 ? 'white' : 'black', 0.28)); }
    screen.box(238, 174, 30, 22, screen.mix('#2a2f4a', '#fff1dd', day)); screen.tri(232, 175, 274, 175, 253, 156, white > 0.5 ? 'white' : screen.mix('#3a2436', '#e2603f', day)); screen.box(248, 180, 10, 10, day < 0.55 || cover > 0.8 ? '#ffd76a' : '#7fb4d8', 2);
    if (wet > 0.05 || white > 0.05) for (k = 0; k < drops.length * Math.max(wet, white); k++) { d = drops[k]; if (white > wet) screen.circle(d.x, d.y, 1.6 + k % 3 * 0.6, 'white'); else { screen.line(d.x, d.y, d.x - 3, d.y + 11, screen.mix(low, 'white', 0.5), 1.6); if (d.y > 192) screen.ring(d.x - 3, 202, 4, screen.mix(near, 'white', 0.4), 1); } }
    // The words
    var p = spring(age / 600), n = String(Math.round(shown)); k = screen.width(n, 72);
    d = screen.mix(top, 'black', 0.45); screen.text(city.name, 19, 15 - (1 - p) * 30, 18, d); screen.text(n, 18 - (1 - p) * 90, 36, 72, d); screen.text(words(hours[at].sky), 19, 111, 18, d);
    screen.text(city.name, 18, 14 - (1 - p) * 30, 18, 'white'); screen.text(n, 16 - (1 - p) * 90, 34, 72, 'white'); screen.ring(16 - (1 - p) * 90 + k + 9, 50, 6, 'white', 3);
    screen.text(words(hours[at].sky), 18, 110, 18, 'white');
    // The day as a bar: turn the knob to slide along it.
    var least = 99, most = -99; for (k = 0; k < hours.length; k++) { least = Math.min(least, hours[k].temp); most = Math.max(most, hours[k].temp + 0.1); }
    screen.box(0, 206, 320, 34, '#0a1022');
    for (k = 0; k < hours.length; k++) { d = hours[k]; y = 5 + 15 * (d.temp - least) / (most - least); x = 13 + k * 15; screen.box(x, 223 - y / 2, 5, y, k === at ? 'white' : has(d.sky, 'rain') || has(d.sky, 'snow') ? '#4fa8ff' : '#4a5676', 2); }
    x = Math.max(34, Math.min(286, 15 + pos * 15)); p = 1 + 0.12 * Math.sin(hop * 3.14); screen.box(x - 29 * p, 223 - 13 * p, 58 * p, 26 * p, '#ffb84a', 13); screen.text(at ? clock(hours[at].hour) : 'Now', x, 223, 18, '#1b1206', 'middle');
    if (wordFor > 0) { p = spring((1 - wordFor) * 6) * clamp(wordFor * 8); d = screen.width(word, 18) + 62; if (p > 0.1) screen.box(160 - d * p / 2, 158 - 19 * p, d * p, 38 * p, '#0d1428', 19); if (p > 0.8) { screen.icon(tag, 160 - d / 2 + 24, 158, 24, '#ffb84a'); screen.text(word, 160 - d / 2 + 44, 149, 18, 'white'); } }
  }
});
