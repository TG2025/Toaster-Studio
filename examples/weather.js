var city = setup.get('city', { name: 'Amsterdam', lat: 52.37, lon: 4.9 }), hours = null, at = 0, problem = '', shown = 0, t = 0, drops = [];
for (var i = 0; i < 26; i++) drops.push({ x: Math.random() * 320, y: Math.random() * 150, v: 0.12 + Math.random() * 0.1 });

function sky(s) {
  s = String(s || '');
  if (s.indexOf('thunder') >= 0) return { icon: 'lightning', word: 'Thunder', top: '#2b2350', low: '#0d0b1e', color: '#ffd166', wet: 1 };
  if (s.indexOf('snow') >= 0 || s.indexOf('sleet') >= 0) return { icon: 'snow', word: 'Snow', top: '#4a6488', low: '#141d2c', color: 'white', wet: 2 };
  if (s.indexOf('rain') >= 0) return { icon: 'rain', word: 'Rain', top: '#22405f', low: '#0a1420', color: '#6cc4ff', wet: 1 };
  if (s.indexOf('fog') >= 0) return { icon: 'wind', word: 'Fog', top: '#4b5560', low: '#14181d', color: '#c9d3dc' };
  if (s.indexOf('cloudy') === 0) return { icon: 'cloud', word: 'Cloudy', top: '#3c4d63', low: '#10161f', color: '#c9d6e6' };
  if (s.indexOf('night') >= 0) return { icon: 'moon', word: s.indexOf('partly') === 0 ? 'Some clouds' : 'Clear', top: '#1d2458', low: '#070a1c', color: '#ffe9a8' };
  return { icon: 'sun', word: s.indexOf('partly') === 0 ? 'Some clouds' : 'Sunny', top: '#2f7fd6', low: '#0c2a55', color: '#ffd166' };
}
function deg(n) { return String(Math.round(n)); }

app({
  name: 'Weather',
  setup: [{ id: 'city', type: 'place', label: 'Your city' }],
  start: function () {
    net.get('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=' + city.lat + '&lon=' + city.lon, {
      every: 1800, list: 'properties.timeseries', take: 13,
      pick: { clock: 'time|clock', temp: 'data.instant.details.air_temperature', wind: 'data.instant.details.wind_speed', sky: 'data.next_1_hours.summary.symbol_code', rain: 'data.next_1_hours.details.precipitation_amount' },
      sample: [{ clock: '14:00', temp: 18.4, wind: 4, sky: 'partlycloudy_day', rain: 0 }, { clock: '15:00', temp: 19.1, wind: 4, sky: 'clearsky_day', rain: 0 }, { clock: '16:00', temp: 18.7, wind: 5, sky: 'cloudy', rain: 0 }, { clock: '17:00', temp: 17, wind: 5, sky: 'rain', rain: 1.2 }, { clock: '18:00', temp: 15.8, wind: 6, sky: 'rain', rain: 0.8 }]
    }, function (data, error) {
      if (data) { hours = data; problem = ''; at = Math.min(at, hours.length - 1); if (!shown) shown = hours[0].temp; }
      else problem = error;
    });
  },
  turn: function (d) { if (hours) at = Math.max(0, Math.min(hours.length - 1, at + d)); },
  press: function () { at = 0; },
  key: function (n) { this.turn(n % 2 ? -1 : 1); },
  tick: function (ms) {
    t += ms;
    if (hours) shown += (hours[at].temp - shown) * Math.min(1, ms / 150);
    for (var i = 0; i < drops.length; i++) { drops[i].y += drops[i].v * ms; if (drops[i].y > 158) { drops[i].y = -8; drops[i].x = Math.random() * 320; } }
  },
  draw: function () {
    if (!hours) {
      screen.fade(0, 0, 320, 240, '#22314a', '#0a0f18');
      screen.icon(problem ? 'wifi' : 'cloud', 160, 92, 64, screen.mix('#22314a', 'white', 0.6 + 0.3 * Math.sin(t / 400)));
      screen.text(problem ? 'No weather right now' : 'Looking outside', 160, 160, 24, 'white', 'middle');
      if (problem) screen.text('Trying again soon', 160, 190, 18, '#a9b6c8', 'middle');
      return;
    }
    var h = hours[at], s = sky(h.sky), i, x;
    screen.fade(0, 0, 320, 240, s.top, s.low);
    for (i = 0; s.wet && i < drops.length; i++) {
      if (s.wet === 2) screen.circle(drops[i].x, drops[i].y, 2, screen.mix(s.top, 'white', 0.6));
      else screen.line(drops[i].x, drops[i].y, drops[i].x - 2, drops[i].y + 9, screen.mix(s.top, s.color, 0.45), 2);
    }
    screen.text(city.name, 16, 14, 18, 'white');
    screen.text(at ? h.clock : 'Now', 304, 14, 18, 'white', 'right');
    screen.text(deg(shown), 24, 48, 96, 'white');
    x = 24 + screen.width(deg(shown), 96) + 10;
    screen.ring(x + 4, 66, 7, 'white', 3);
    screen.icon(s.icon, 244, 92 + 3 * Math.sin(t / 900), 92, s.color);
    screen.text(s.word + (h.rain ? ', ' + h.rain + ' mm' : ''), 304, 146, 18, 'white', 'right');
    for (i = 0; i < 5; i++) {
      var k = Math.max(0, Math.min(hours.length - 5, at - 2)) + i, f = hours[k];
      if (!f) break;
      x = 12 + i * 60;
      screen.box(x, 174, 56, 54, k === at ? screen.mix(s.low, 'white', 0.24) : screen.mix(s.low, 'white', 0.08), 14);
      screen.text(k ? f.clock.slice(0, 2) : 'Now', x + 28, 187, 14, '#c3cfdd', 'middle');
      screen.text(deg(f.temp), x + 28, 211, 24, 'white', 'middle');
    }
  }
});
