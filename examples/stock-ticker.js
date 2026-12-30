var picked = [setup.get('a', 'AAPL'), setup.get('b', 'NVDA'), setup.get('c', 'TSLA'), setup.get('d', 'MSFT')];
var stocks = [], now = 0, glide = [0, 0, 0, 0], big = store.get('big', false), flash = 0, problem = '', t = 0;
for (var i = 0; i < 4; i++) stocks.push({ name: String(picked[i]).toUpperCase().slice(0, 8), price: null });
var EXAMPLES = [{ price: 212.48, change: 1.42, low: 208.1, high: 213.9, open: 209.3 }, { price: 184.2, change: 2.87, low: 178.6, high: 185, open: 179.4 }, { price: 251.7, change: -1.94, low: 249.8, high: 259.2, open: 257.1 }, { price: 498.15, change: 0.36, low: 494, high: 500.3, open: 496.2 }];

function ask(i) {
  net.get('https://finnhub.io/api/v1/quote?symbol=' + encodeURIComponent(stocks[i].name) + '&token={key}', {
    every: 60, pick: { price: 'c', change: 'dp', low: 'l', high: 'h', open: 'o' }, sample: EXAMPLES[i]
  }, function (d, error) {
    problem = error;
    if (!d) return;
    if (!d.price) { stocks[i].wrong = true; return; }
    if (stocks[i].price === null) glide[i] = d.price;
    if (stocks[i].price !== d.price) { stocks[i].lit = 1; }
    for (var k in d) stocks[i][k] = d[k];
  });
}
function money(n) { return n >= 1000 ? n.toFixed(0) : n.toFixed(2); }
function tint(s) { return s.change >= 0 ? '#34d17c' : '#ff5d5d'; }
function change(s) { return (s.change >= 0 ? '+' : '') + s.change.toFixed(2) + '%'; }
function wait() { return problem === 'key' ? 'Check your key' : problem === 'setup' ? 'Connect me first' : problem ? 'No connection' : 'Loading'; }

app({
  name: 'My stocks',
  setup: [
    { id: 'key', type: 'key', label: 'Stock prices from Finnhub', host: 'finnhub.io', url: 'https://finnhub.io/register', steps: ['Make a free account on finnhub.io.', 'Your API key is at the top of the dashboard. Copy it.', 'Paste it here.'] },
    { id: 'a', type: 'text', label: 'First stock', start: 'AAPL' }, { id: 'b', type: 'text', label: 'Second stock', start: 'NVDA' },
    { id: 'c', type: 'text', label: 'Third stock', start: 'TSLA' }, { id: 'd', type: 'text', label: 'Fourth stock', start: 'MSFT' }
  ],
  start: function () { for (var i = 0; i < 4; i++) ask(i); },
  key: function (n) { if (big && now === n - 1) big = false; else { now = n - 1; big = true; } flash = 1; store.set('big', big); },
  turn: function (d) { now = (now + d + 4) % 4; flash = 1; },
  press: function () { big = !big; store.set('big', big); },
  tick: function (ms) {
    t += ms; flash = Math.max(0, flash - ms / 300);
    for (var i = 0; i < 4; i++) { var s = stocks[i]; s.lit = Math.max(0, (s.lit || 0) - ms / 900); if (s.price !== null) glide[i] += (s.price - glide[i]) * Math.min(1, ms / 200); }
  },
  draw: function () {
    screen.clear('#070b14');
    var i, s, c, x, y;
    if (!big) {
      for (i = 0; i < 4; i++) {
        s = stocks[i]; x = 12 + (i % 2) * 154; y = 12 + Math.floor(i / 2) * 114;
        c = s.price === null ? '#7f8aa0' : tint(s);
        screen.box(x, y, 142, 102, screen.mix('#141a28', c, 0.05 + 0.25 * s.lit + (i === now ? 0.25 * flash : 0)), 20);
        screen.text(s.name, x + 14, y + 12, 18, 'white');
        if (s.price === null) { screen.text(s.wrong ? 'Not found' : wait(), x + 14, y + 54, 14, '#9aa6bb'); continue; }
        screen.icon(s.change >= 0 ? 'trend' : 'down', x + 120, y + 23, 22, c);
        screen.text(money(glide[i]), x + 14, y + 38, screen.fit(money(s.price), 116, 32), 'white');
        screen.text(change(s), x + 14, y + 74, 18, c);
      }
      return;
    }
    s = stocks[now]; c = s.price === null ? '#7f8aa0' : tint(s);
    screen.fade(0, 0, 320, 240, screen.mix('#070b14', c, 0.2 + 0.12 * s.lit), '#070b14');
    screen.text(s.name, 20, 18, 24, 'white');
    for (i = 0; i < 4; i++) screen.circle(248 + i * 18, 31, i === now ? 5 : 3, i === now ? 'white' : '#55607a');
    if (s.price === null) { screen.icon('chart', 160, 104, 64, c); screen.text(s.wrong ? 'We can not find this one' : wait(), 160, 166, 24, 'white', 'middle'); return; }
    screen.text(money(glide[now]), 160, 94, screen.fit(money(s.price), 284, 72), 'white', 'middle');
    screen.box(104, 130, 112, 34, screen.mix('#070b14', c, 0.28), 17);
    screen.text(change(s), 160, 147, 18, c, 'middle');
    var part = s.high > s.low ? Math.max(0, Math.min(1, (glide[now] - s.low) / (s.high - s.low))) : 0.5;
    screen.box(20, 192, 280, 6, '#263049', 3);
    screen.box(20, 192, Math.max(6, 280 * part), 6, c, 3);
    screen.circle(20 + 280 * part, 194.5, 8, 'white');
    screen.text(money(s.low), 20, 210, 14, '#9aa6bb');
    screen.text('Today', 160, 217, 14, '#9aa6bb', 'middle');
    screen.text(money(s.high), 300, 210, 14, '#9aa6bb', 'right');
  }
});
