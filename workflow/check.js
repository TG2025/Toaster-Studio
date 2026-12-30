// Step 3 of the workflow: try an app before anyone sees it.
// Reads the code (old-style JavaScript only, which is what the Playdeck runs), then plays it for a while with every key,
// the knob and a press, skips half an hour ahead, and opens it once without a clock.
// Returns { ok, message, warnings, usesKeys, shots }. The message goes back to Claude to repair the app; the shots, up to
// four screens that differ the most ({ when, pixels }), go back to Claude to polish the look.
// In the browser it runs inside the worker of the player; needs acorn, fonts.js, icons.js and runtime.js.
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
      var open = function (host) { var d = root.PlaydeckRuntime.create(host || {}); d.load(code); return d; };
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
      if (wide.w > W) return { ok: false, usesKeys: usesKeys, message: 'the text "' + wide.text.slice(0, 40) + '" is ' + wide.w + ' pixels wide, too wide for the ' + W + ' pixel screen. Use a smaller size or shorter text.' };
    } catch (e) {
      var m = /app\.js:(\d+)/.exec((e && e.stack) || '');
      return { ok: false, usesKeys: usesKeys, message: (m ? 'line ' + Math.max(1, m[1] - 3) + ': ' : '') + ((e && e.message) || e) + ' (while ' + step + ')' };
    }
    return { ok: true, usesKeys: usesKeys, warnings: warnings, message: warnings.join('; '), shots: pick(seen, 4) };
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
