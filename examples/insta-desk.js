var page = store.get('page', 1), goal = store.get('goal', 0) || Math.max(1, Math.round(Number(setup.get('goal', 10000)) || 10000));
var fans = -1, base = 0, name = '', posts = null, whyFans = '', whyPosts = '', seen = '', shown = 0, at = 0, pos = 0, pick = 0, best = 0, ring = 0, age = 0, t = 0, hop = 0, asked = false, won = false;
var bits = [], lines = ['', ''], i;
for (i = 0; i < 26; i++) bits.push({ x: 0, y: 0, vx: 0, vy: 0, c: 0, s: 0, life: 0 });
var PURPLE = '#8a3ffc', PINK = '#ff2f7e', ORANGE = '#ffa14a', CARD = '#15101c', SOFT = '#a99db8', GLOW = [];
for (i = 0; i < 24; i++) GLOW.push(i < 12 ? screen.mix(PURPLE, PINK, i / 12) : screen.mix(PINK, ORANGE, (i - 12) / 12));
var DAY = 86400;

function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function spring(v) { v = clamp(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }
function ease(v) { v = 1 - clamp(v); return 1 - v * v * v; }
function comma(n) { n = String(Math.round(n)); return n.length > 3 ? comma(n.slice(0, -3)) + ',' + n.slice(-3) : n; }
function ago(s) { s = -s; return s < 3600 ? Math.max(1, Math.round(s / 60)) + ' min ago' : s < DAY ? Math.round(s / 3600) + ' h ago' : s < DAY * 1.5 ? 'Yesterday' : Math.round(s / DAY) + ' days ago'; }
function why(e) { return e === 'setup' ? 'Connect Instagram' : e === 'key' ? 'Token refused' : e === 'offline' ? 'No Wi-Fi' : e === 'busy' ? 'Instagram is busy' : e === 'notfound' ? 'Account not found' : 'Instagram gave no answer'; }
function stamp() { var c = time.clock(); return c ? c.hour + ':' + (c.minute < 10 ? '0' : '') + c.minute : ''; }
function cut(s, w, size) { if (screen.width(s, size) <= w) return s; while (s.length > 1 && screen.width(s + '...', size) > w) s = s.slice(0, -1); return s + '...'; }
// Two lines of the caption, made once for each post.
function words() {
  var w = String((posts && posts[at] && posts[at].text) || 'No words with this one').split(' '), a = '', k = 0;
  while (k < w.length && screen.width(a + w[k], 24) < 248) a += w[k++] + ' ';
  lines[0] = a || cut(w[k++], 248, 24); lines[1] = cut(w.slice(k, k + 12).join(' '), 248, 24);
}
// kind 0: hearts that rise. 1: confetti.
function burst(kind, n) {
  for (var k = 0; k < bits.length && n; k++, n--) { var b = bits[k]; b.life = 1 + Math.random() * 0.5; b.s = kind ? 0 : 20 + Math.random() * 18; b.c = Math.floor(Math.random() * 24); b.x = kind ? 160 : 60 + Math.random() * 200; b.y = kind ? 110 : 214 + Math.random() * 60; b.vx = (Math.random() - 0.5) * (kind ? 0.42 : 0.05); b.vy = kind ? -0.08 - Math.random() * 0.24 : -0.09 - Math.random() * 0.1; }
}
function show(n) { page = n; age = 0; hop = 1; ring = 0; won = false; for (var k = 0; k < bits.length; k++) bits[k].life = 0; if (n === 1) { shown = base; if (fans > base) burst(0, 14); } }
function media() {
  if (asked) return; asked = true;
  net.get('https://graph.facebook.com/v26.0/{account}/media?fields=caption,like_count,comments_count,timestamp&limit=10', {
    every: 300, headers: { Authorization: 'Bearer {token}' }, list: 'data', take: 10, pick: { text: 'caption', likes: 'like_count', talk: 'comments_count', ago: 'timestamp|in' }, sample: [
    { text: 'First light in the new studio', likes: 412, talk: 38, ago: -0.2 * DAY }, { text: 'How we pack every order by hand', likes: 684, talk: 52, ago: -1.3 * DAY },
    { text: 'Three colors, one tough choice', likes: 530, talk: 121, ago: -3 * DAY }, { text: 'Behind the scenes on a rainy Monday', likes: 298, talk: 19, ago: -5 * DAY },
    { text: 'It is finally here. Meet our little desk friend', likes: 1284, talk: 207, ago: -7 * DAY }, { text: 'Your desks, our favorites', likes: 746, talk: 64, ago: -10 * DAY },
    { text: 'The very first sketch', likes: 389, talk: 27, ago: -13 * DAY }, { text: 'Coffee, music, making things', likes: 455, talk: 31, ago: -17 * DAY },
    { text: 'We tried it in orange', likes: 902, talk: 88, ago: -21 * DAY }, { text: 'Hello from a very small team', likes: 617, talk: 73, ago: -28 * DAY }]
  }, function (d, e) {
    whyPosts = e; if (!d) return;
    if (!posts) pos = 0; posts = d; at = Math.min(at, d.length - 1); best = 0;
    for (var k = 1; k < d.length; k++) if ((d[k].likes || 0) > (d[best].likes || 0)) best = k;
    if (page !== 3) pick = best; words();
  });
}

app({
  name: 'Insta Desk',
  setup: [
    { id: 'token', type: 'key', label: 'Your Instagram access token', host: 'graph.facebook.com', url: 'https://developers.facebook.com/apps', steps: ['Make an app for your business on developers.facebook.com and choose Instagram.', 'Add your Instagram business account and accept the invite in Instagram.', 'Click Generate token and copy it right away. Paste it here.'] },
    { id: 'account', type: 'text', label: 'Your Instagram account ID, a long number' },
    { id: 'goal', type: 'number', label: 'Your follower goal', start: 10000 }
  ],
  start: function () {
    net.get('https://graph.facebook.com/v26.0/{account}?fields=username,followers_count,media_count', {
      every: 300, headers: { Authorization: 'Bearer {token}' }, pick: { name: 'username', fans: 'followers_count', posts: 'media_count' }, sample: { name: 'your.studio', fans: 9862, posts: 214 }
    }, function (d, e) {
      whyFans = e;
      if (d && d.fans !== null) {
        var c = time.clock(), day = c ? c.day + '-' + c.month : '', old = store.get('day', null), first = fans < 0, more = !first && d.fans > fans;
        name = d.name || ''; fans = d.fans; seen = stamp();
        if (!setup.has('token')) base = fans - 38;   // only in the preview, with example numbers
        else if (old && (old.d === day || !day)) base = old.n;
        else { base = fans; if (day) store.set('day', { d: day, n: fans }); }
        if (first) show(page); else if (more && page === 1) burst(0, 14);
      }
      media();
    });
  },
  key: function (n) { show(n); store.set('page', n); if (n === 3) pick = best; },
  turn: function (d) {
    hop = 1;
    if (page === 4) { var step = goal >= 20000 ? 1000 : goal >= 2000 ? 500 : 50; goal = Math.max(step, Math.round(goal / step + d) * step); store.set('goal', goal); if (fans < goal) won = false; return; }
    if (!posts) return;
    if (page === 3) pick = Math.max(0, Math.min(posts.length - 1, pick + d));
    if (page === 2) { at = Math.max(0, Math.min(posts.length - 1, at + d)); words(); }
  },
  press: function () { if (page === 2) { at = 0; words(); } if (page === 3) pick = best; if (page === 1) show(1); hop = 1; },
  tick: function (ms) {
    t += ms; age += ms; hop = Math.max(0, hop - ms / 260);
    if (fans >= 0 && age > 180) { shown += (fans - shown) * Math.min(1, ms / 260); if (fans - shown < 0.02) shown = fans; }
    pos += (at - pos) * Math.min(1, ms / 90);
    if (page === 4 && fans >= 0) { ring += (Math.min(1, fans / goal) - ring) * Math.min(1, ms / 150); if (!won && fans >= goal && ring > 0.985) { won = true; burst(1, 26); } }
    for (var k = 0; k < bits.length; k++) { var b = bits[k]; if (b.life <= 0) continue; b.life -= ms / (b.s ? 1500 : 1700); b.x += (b.vx + (b.s ? Math.sin(t / 240 + k) * 0.03 : 0)) * ms; b.y += b.vy * ms; if (!b.s) b.vy += 0.00036 * ms; }
  },
  draw: function () {
    var k, x, y, h, p, s, b, d, pulse = 0.5 + 0.5 * Math.sin(t / 700);
    screen.clear(); for (k = 0; k < 24; k += 2) screen.box(0, 0, 1, 1, GLOW[k]); screen.box(0, 0, 1, 1, SOFT); screen.box(0, 0, 1, 1, CARD); screen.box(0, 0, 1, 1, 'white'); screen.box(0, 0, 1, 1, 'black');
    if (fans < 0 && (page === 1 || page === 4) || !posts && (page === 2 || page === 3)) {
      s = page === 1 || page === 4 ? whyFans : whyPosts;
      for (k = 0; k < 24; k++) screen.arc(160, 96, 46, 7, k * 15 + (s ? 0 : t / 4), k * 15 + 12 + (s ? 0 : t / 4), GLOW[k < 12 ? k * 2 : 47 - k * 2]);
      screen.icon(s ? 'wifi' : 'heart', 160, 96, 40 + (s ? 0 : 4 * pulse), 'white'); screen.text(s ? why(s) : 'Counting hearts', 160, 176, 24, 'white', 'middle'); if (s === 'setup' || s === 'key') screen.text('on toastygear.com', 160, 206, 18, SOFT, 'middle');
      return;
    }
    if (page === 1) {
      s = comma(fans); h = screen.fit(s, 292, 96); y = 98; x = 160 - screen.width(s, h) / 2;
      // Every digit is a wheel. A wheel turns when the one to its right goes round.
      for (k = 0; k < s.length; k++) {
        b = s.charAt(k); d = screen.width(b === ',' ? ',' : '0', h); p = screen.width(b, h);
        if (b === ',') screen.text(',', x, y - h / 2, h, 'white');
        else {
          var place = Math.pow(10, s.slice(k + 1).replace(/,/g, '').length), v = shown / place, low = Math.floor(v), f = place === 1 ? v - low : Math.max(0, (v - low) * place - (place - 1));
          low = low % 10; screen.text(low, x + p / 2, y - f * h, h, 'white', 'middle'); if (f > 0.01) screen.text((low + 1) % 10, x + p / 2, y + (1 - f) * h, h, 'white', 'middle');
        }
        x += p;
      }
      screen.box(0, y - h * 1.5, 320, h * 1.06, 'black'); screen.box(0, y + h * 0.44, 320, 240 - y - h * 0.44, 'black');
      screen.fade(0, 184, 320, 52, 'black', '#4a1242'); for (k = 0; k < 24; k++) screen.box(k * 13.4, 235, 14, 5, GLOW[k]);
      p = spring(age / 420); for (k = 0; k < 12; k++) screen.arc(34, 32, 19 * p, 3.5, k * 30 + t / 30, k * 30 + 32 + t / 30, GLOW[k < 6 ? k * 4 : 47 - k * 4]);
      if (p > 0.6) screen.icon('user', 34, 32, 20, 'white'); screen.text(cut(name, 160, 18), 64, 22, 18, 'white'); screen.text('followers', 304, 24, 14, SOFT, 'right');
      p = spring(age / 420 - 0.9); s = fans - base; s = (s < 0 ? '-' : '+') + comma(Math.abs(s)) + ' today'; d = screen.width(s, 24) + 66;
      if (p > 0.15) { screen.box(160 - d * p / 2, 176 - 21 * p, d * p, 42 * p, fans >= base ? PINK : '#4a4058', 21 * p); if (p > 0.8) { screen.icon(fans >= base ? 'heart' : 'down', 180 - d / 2 + 4, 176, 24 + 5 * Math.max(0, Math.sin(t / 190)), 'white'); screen.text(s, 198 - d / 2 + 4, 163, 24, 'white'); } }
    }
    if (page === 2) {
      for (k = 0; k < posts.length; k++) { d = 288 / posts.length; screen.box(16 + k * d, 14, d - 4, 5, k === at ? 'white' : k < at ? PINK : '#3a3044', 2); }
      for (k = Math.max(0, Math.floor(pos)); k <= Math.min(posts.length - 1, Math.ceil(pos)); k++) {
        p = k === at ? spring(age / 380 + 0.4) : 1; x = 16 + (k - pos) * 316 + (1 - p) * 90; b = posts[k];
        screen.fade(x, 34, 288, 118, k % 3 === 1 ? ORANGE : PURPLE, k % 3 === 2 ? ORANGE : PINK, 22);
        screen.circle(x + 252, 66 + 3 * pulse, 25, k % 3 === 1 ? '#ffb56c' : '#a35cff'); screen.icon(['camera', 'gift', 'palette', 'rain', 'sparkle', 'desktop', 'pencil', 'coffee', 'brush', 'hand'][k], x + 252, 66 + 3 * pulse, 32, 'white');
        if (k === at) { screen.text(lines[0], x + 18, lines[1] ? 90 : 112, 24, 'white'); screen.text(lines[1], x + 18, 117, 24, 'white'); screen.text(ago(b.ago || 0), x + 18, 48, 18, 'white'); }
        screen.box(x, 164, 172, 62, CARD, 20); screen.box(x + 182, 164, 106, 62, CARD, 20);
        p = ease(age / 500 - 0.2) * (k === at ? 1 - hop * 0.3 : 1);
        screen.icon('heart', x + 32, 195, 32 * (1 + 0.16 * Math.max(0, Math.sin(t / 170))), PINK); screen.text(b.likes === null ? '-' : comma(b.likes * p), x + 58, 195 - 20, 40, 'white');
        screen.icon('chat', x + 206, 195, 24, ORANGE); screen.text(b.talk === null ? '-' : comma(b.talk * p), x + 226, 195 - 13, 24, 'white');
      }
    }
    if (page === 3) {
      b = posts[pick]; p = posts[best].likes || 1; d = 292 / posts.length;
      for (k = 0; k < posts.length; k++) {
        h = Math.max(8, 118 * (posts[k].likes || 0) / p * Math.max(0, spring(age / 460 - k * 0.09))); x = 16 + k * d; y = 226 - h;
        if (k === best) { screen.fade(x, y, d - 6, h, ORANGE, PINK, 7); if (age > 700) screen.icon('crown', x + d / 2 - 3, y - 15 + 2 * Math.sin(t / 240), 24, ORANGE); }
        else screen.box(x, y, d - 6, h, k === pick ? 'white' : '#3d2f4d', 7);
        if (k === pick && k !== best) screen.circle(x + d / 2 - 3, y - 10 + 2 * Math.sin(t / 240), 3, 'white');
      }
      screen.icon('heart', 32, 34, 32 + 6 * hop, PINK); screen.text(comma((b.likes || 0) * ease(age / 500)), 56, 14, 40, 'white'); screen.text(ago(b.ago || 0), 304, 24, 18, SOFT, 'right');
      screen.text(cut(String(b.text || ''), 288, 18), 16, 60, 18, pick === best ? ORANGE : SOFT);
    }
    if (page === 4) {
      screen.ring(160, 120, 108, '#241a2e', 18);
      for (k = 0; k < 24; k++) if (ring > k / 24) screen.arc(160, 120, 108, 18, k * 15 - 1, Math.min(k * 15 + 15.5, 360 * ring), GLOW[k]);
      x = ring * 6.283; if (ring > 0.01) screen.circle(160 + 99 * Math.sin(x), 120 - 99 * Math.cos(x), 9 + 2 * pulse, 'white');
      if (fans >= goal) {
        p = won ? spring((age % 100000) / 500) : 0.8; screen.icon('trophy', 160, 86, 64 * p + 5 * pulse, ORANGE); screen.text('Goal reached', 160, 142, 24, 'white', 'middle'); screen.text(comma(goal), 160, 172, 18, SOFT, 'middle');
      } else {
        screen.icon('target', 160, 62, 32 + 6 * hop, PINK); s = comma(goal - fans); screen.text(s, 160, 116, screen.fit(s, 150, 72), 'white', 'middle'); screen.text('to go', 160, 160, 18, 'white', 'middle'); screen.text('of ' + comma(goal), 160, 184, 14, SOFT, 'middle');
      }
    }
    for (k = 0; k < bits.length; k++) { b = bits[k]; if (b.life <= 0) continue; if (b.s) screen.icon('heart', b.x, b.y, b.s * Math.min(1, b.life * 2.5), GLOW[b.c & 30]); else screen.box(b.x, b.y, 4 + 5 * Math.abs(Math.sin(t / 90 + k)), 8, GLOW[b.c & 30], 1); }
    s = page === 1 || page === 4 ? whyFans : whyPosts; if (s) { s = why(s) + ', from ' + seen; d = screen.width(s, 14) + 20; screen.box(160 - d / 2, 216, d, 22, '#3a1026', 11); screen.text(s, 160, 227, 14, 'white', 'middle'); }
  }
});
