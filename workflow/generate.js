// The workflow behind "type an idea, get an app". Works in the browser and in the Toaster API (a Cloudflare Worker).
//
//   1. ask      the idea, or a change to the app so far, goes to Claude with the guide in app-api.md
//   2. check    check.js plays the app with every key and the knob
//   2b. probe   requests to the internet that need no account are tried for real
//   3. repair   if that fails, Claude gets the message and fixes its own app, at most twice
//   4. polish   Claude sees four screens of its app and improves the look; if that breaks something, the app stays as it was
//   5. preview  player.js shows it on a virtual Playdeck
//   6. install  install.js sends it over USB
//
// makeApp({ ask, check, probe, look, messages, onStep, repair }) does steps 1 to 4 and returns { name, about, code, usesKeys, messages }.
//   ask(messages, repair)  resolves to { name, about, code }
//   check(code)            resolves to { ok, message, usesKeys, shots }
//   probe(requests)        resolves to '' or what went wrong. After two repairs the app is given anyway
//   look(messages, shots)  resolves to the text of Claude's answer: GOOD, or edits (see improve). Leave it out to skip step 4.
(function (root) {
  var REPAIRS = 2;

  function clean(r) {
    var code = String((r && r.code) || '').replace(/^\s*```[a-z]*\n/, '').replace(/\n```\s*$/, '');
    return { name: String((r && r.name) || 'My app').replace(/[^\x20-\x7e]/g, '').trim().slice(0, 24) || 'My app', about: String((r && r.about) || '').slice(0, 400), code: code };
  }
  function asAnswer(r) { return { role: 'assistant', content: JSON.stringify({ name: r.name, about: r.about, code: r.code }) }; }

  // Applies edits like "<<<<, old lines, ====, new lines, >>>>". Returns null when one of them doesn't fit exactly once.
  function improve(code, text) {
    var found = 0, ok = true;
    String(text).replace(/\r/g, '').replace(/^<{4,}[^\n]*\n([\s\S]*?)\n={4,}[ \t]*\n([\s\S]*?)\n?^>{4,}/gm, function (all, old, now) {
      found++;
      var at = code.indexOf(old), size = old.length;
      if (at < 0) {
        // The same lines with other spaces around them.
        var lines = code.split('\n'), want = old.trim().split('\n').map(function (l) { return l.trim(); }), hits = [];
        for (var i = 0; i + want.length <= lines.length; i++) if (want.every(function (l, k) { return lines[i + k].trim() === l; })) hits.push(i);
        if (hits.length !== 1) { ok = false; return ''; }
        at = lines.slice(0, hits[0]).join('\n').length + (hits[0] ? 1 : 0); size = lines.slice(hits[0], hits[0] + want.length).join('\n').length;
      } else if (!old.trim() || code.indexOf(old, at + 1) >= 0) { ok = false; return ''; }
      if (ok) code = code.slice(0, at) + now + code.slice(at + size);
      return '';
    });
    return found && ok ? code : null;
  }

  async function polish(o, r, c) {
    try {
      var code = improve(r.code, await o.look(o.messages.concat([asAnswer(r)]), c.shots));
      if (!code || code === r.code) return c;
      var again = await o.check(code);
      if (!again.ok) return c;
      r.code = code; return again;
    } catch (e) { return c; }
  }

  async function makeApp(o) {
    var messages = o.messages.slice(), step = o.onStep || function () {};
    step('writing');
    for (var i = 0; ; i++) {
      var r = clean(await o.ask(messages, i > 0 || !!o.repair));
      if (!r.code) return { refused: true, name: r.name, about: r.about, messages: messages.concat([asAnswer(r)]) };
      step('checking');
      var c = await o.check(r.code);
      if (c.ok && o.probe && c.requests && c.requests.length && i < REPAIRS) { var wrong = await o.probe(c.requests); if (wrong) c = { ok: false, live: true, message: wrong }; }
      if (c.ok && o.look && c.shots && c.shots.length) { step('polishing'); c = await polish(o, r, c); }
      if (c.ok) return { name: r.name, about: r.about, code: r.code, usesKeys: !!c.usesKeys, messages: o.messages.concat([asAnswer(r)]) };
      if (i >= REPAIRS) { var e = new Error(c.message); e.code = 'build'; throw e; }
      step('fixing');
      messages = messages.concat([asAnswer(r), { role: 'user', content: (c.live ? 'The app works, but its live data does not. ' : 'The app fails its test on the Playdeck: ') + c.message + '\nFix that and return the complete app.' }]);
    }
  }

  // For the Toaster API: the request to Claude for one step 1 or 3. `guide` is the text of app-api.md.
  function claudeRequest(guide, messages, model) {
    return {
      model: model || 'claude-sonnet-5-6',
      max_tokens: 12000,
      system: [{ type: 'text', text: guide, cache_control: { type: 'ephemeral' } }],
      tools: [{
        name: 'playdeck_app', description: 'Hand over the finished Playdeck app.',
        input_schema: { type: 'object', additionalProperties: false, required: ['name', 'about', 'code'], properties: { name: { type: 'string' }, about: { type: 'string' }, code: { type: 'string' } } }
      }],
      tool_choice: { type: 'tool', name: 'playdeck_app' },
      messages: messages
    };
  }
  function claudeAnswer(response) {
    if (response.stop_reason === 'max_tokens') throw new Error('too long');
    var part = (response.content || []).filter(function (p) { return p.type === 'tool_use'; })[0];
    if (!part) throw new Error('no app in the answer');
    return clean(part.input);
  }

  root.PlaydeckWorkflow = { makeApp: makeApp, improve: improve, claudeRequest: claudeRequest, claudeAnswer: claudeAnswer };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PlaydeckWorkflow;
})(typeof self !== 'undefined' ? self : globalThis);
