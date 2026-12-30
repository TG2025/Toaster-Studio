// Step 3 of the workflow: try an app before anyone sees it.
// Reads the code (old-style JavaScript only, which is what the Playdeck runs), then plays it for a while with every key,
// the knob and a press, skips half an hour ahead, and opens it once without a clock.
// Returns { ok, message, warnings, usesKeys, shots }. The message goes back to Claude to repair the app; the shots, up to
// four screens that differ the most ({ when, pixels }), go back to Claude to polish the look.
// In the browser it runs inside the worker of the player; needs acorn, fonts.js, icons.js, net.js and runtime.js.
// Live data is not asked for here: the app gets its own example data, and is opened once more while nothing can be reached.
(function (root) {
  function run(code) {
    var acorn = root.acorn || (typeof require === 'function' ? require('acorn') : null), usesKeys = /\bkeys\s*\.\s*(send|media)\b/.test(code);
    if (acorn) {
      try { acorn.parse(code, { ecmaVersion: 5 }); } catch (e) {
        return { ok: false, usesKeys: usesKeys, message: 'line ' + (e.loc ? e.loc.line : 0) + ': ' + String(e.message).replace(/ \(\d+:\d+\)$/, '') + '. Use ES5 only: var and function, no const, let, arrows, classes or template strings.' };
      }
    }
    var step = 'loading', warnings = [], seen = [], deck;
    try {
      var open = function (host) { var d = root.PlaydeckRuntime.create(host || {}); d.setup = d.load(code).setup; return d; };
      var play = function (n) { for (var i = 0; i < n; i++) deck.frame(40); };
      var keep = function (when) { seen.push({ when: when, pixels: deck.picture() }); };
      var W = root.PlaydeckRuntime.W, lit = 0;
      deck = open();
      step = 'drawing'; play(25); keep('after opening');
      for (var i = 0; i < deck.buffer.length; i++) if (deck.buffer[i] !== deck.buffer[0]) { lit = 1; break; }
      if (!lit) warnings.push('the screen stays empty at the start');
      var actions = [['turning the knob', function () { deck.turn(1); }], ['pressing the knob', function () { deck.press(); }]];
      [1, 2, 3, 4].forEach(function (n) { actions.push(['pressing key ' + n, function () { deck.key(n, true); play(3); if (!round) keep('while key ' + n + ' is down'); deck.key(n, false); }]); });
      for (var round = 0; round < 3; round++) actions.forEach(function (a) { step = a[0]; a[1](); play(8); if (!round) keep('after ' + a[0]); });
      for (var j = 0; j < 40; j++) { step = 'turning the knob'; deck.turn(j < 20 ? 1 : -1); play(1); }
      step = 'running for a while'; play(250); keep('after playing for a while');
      var wide = deck.widest();
      // What a timer shows at the end: start with the knob, or else with key 1, and skip half an hour.
      ['press', 'key'].forEach(function (how) {
        step = 'running for half an hour';
        deck = open(); play(10); if (how === 'press') deck.press(); else { deck.key(1, true); deck.key(1, false); }
        play(50); keep(how === 'press' ? 'after opening and pressing the knob' : 'after opening and pressing key 1');
        for (var k = 0; k < 18000; k++) deck.frame(100, true);
        play(12); keep('half an hour later');
      });
      if (deck.widest().w > wide.w) wide = deck.widest();
      step = 'opening while the time is not known: time.clock() is null'; deck = open({ clock: function () { return null; } }); play(3);
      if (/\bnet\s*\./.test(code)) {
        step = 'no internet: the answer function gets null and the error "offline"'; deck = open({ noNet: true }); play(12); keep('without internet');
        actions.forEach(function (a) { step = a[0] + ' without internet'; a[1](); play(3); });
        if (deck.widest().w > wide.w) wide = deck.widest();
      }
      var problem = needs(deck.setup, code); if (problem) return { ok: false, usesKeys: usesKeys, message: problem };
      if (wide.w > W) return { ok: false, usesKeys: usesKeys, message: 'the text "' + wide.text.slice(0, 40) + '" is ' + wide.w + ' pixels wide, too wide for the ' + W + ' pixel screen. Use a smaller size or shorter text.' };
    } catch (e) {
      var m = /app\.js:(\d+)/.exec((e && e.stack) || '');
      return { ok: false, usesKeys: usesKeys, message: (m ? 'line ' + Math.max(1, m[1] - 3) + ': ' : '') + ((e && e.message) || e) + ' (while ' + step + ')' };
    }
    return { ok: true, setup: deck.setup, requests: asks(root, code, deck.setup), usesKeys: usesKeys, warnings: warnings, message: warnings.join('; '), shots: pick(seen, 4) };
  }
  // What the app asks the internet right after opening and needs no account for, so the page can try it for real.
  function asks(root, code, setup) {
    var out = [], values = {};
    if (!/\bnet\s*\./.test(code)) return out;
    setup.forEach(function (s) { if (s.type === 'place') values[s.id] = { name: 'Amsterdam', lat: 52.37, lon: 4.9 }; else if (s.type === 'choice') values[s.id] = s.start === undefined ? s.options[0] : s.start; else if (s.start !== undefined) values[s.id] = s.start; });
    try { var d = root.PlaydeckRuntime.create({ net: function (id, text) { out.push(text); } }); d.load(code, '', JSON.stringify(values)); for (var i = 0; i < 40; i++) d.frame(40); } catch (e) { /* needs its account first */ }
    return out;
  }
  // Is the setup list something the page can show, and does it match what the code uses?
  function needs(list, code) {
    var TYPES = ['text', 'number', 'choice', 'place', 'key', 'link', 'account'], names = {}, used = {}, m, i;
    if (!Array.isArray(list)) return 'setup must be a list';
    if (list.length > 6) return 'setup has more than 6 steps';
    for (i = 0; i < list.length; i++) {
      var s = list[i] || {}, at = 'setup step ' + (i + 1) + ' ';
      if (!/^[A-Za-z]\w{0,23}$/.test(s.id || '')) return at + 'needs an id of letters and digits';
      if (TYPES.indexOf(s.type) < 0) return at + 'needs a type: ' + TYPES.join(', ');
      if (!s.label) return at + 'needs a label';
      if (s.type === 'choice' && !(Array.isArray(s.options) && s.options.length)) return at + 'needs options';
      if (s.type === 'key' && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s.host || '')) return at + 'needs host, the one website this key is for, such as api.example.com';
      if ((s.type === 'key' || s.type === 'link') && !(Array.isArray(s.steps) && s.steps.length)) return at + 'needs steps that tell a beginner where to find it';
      if (s.type === 'account' && !s.service) return at + 'needs a service';
      if (s.url && !/^https:\/\//.test(s.url)) return at + 'has a url that does not start with https://';
      names[s.id] = 1;
    }
    var find = /setup\s*\.\s*(?:get|has)\s*\(\s*['"](\w+)['"]/g;
    while ((m = find.exec(code))) used[m[1]] = 1;
    for (i in used) if (!names[i]) return 'the code asks for setup "' + i + '", but app({ setup: [...] }) has no step with that id';
    for (i in names) if (!used[i] && code.indexOf('{' + i + '}') < 0 && code.indexOf('{' + i + '.') < 0) return 'setup step "' + i + '" is never used';
    if (/\bnet\s*\.\s*get\b/.test(code) && !/\bsample\s*:/.test(code)) return 'net.get needs a sample, so the app can be shown before it is connected';
    return '';
  }
  // The first screen, then each time the one that looks least like those already chosen.
  function pick(seen, n) {
    var chosen = [seen[0]];
    var far = function (a, b) { for (var i = 0, d = 0; i < a.length; i += 28) d += Math.min(96, Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])); return d; };
    while (chosen.length < n) {
      var best = 0, next = null;
      seen.forEach(function (s) { var d = Infinity; chosen.forEach(function (c) { d = Math.min(d, far(s.pixels, c.pixels)); }); if (d > best) { best = d; next = s; } });
      if (best < 4000) break;
      chosen.push(next);
    }
    return chosen;
  }
  root.PlaydeckCheck = { run: run };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PlaydeckCheck;
})(typeof self !== 'undefined' ? self : globalThis);
