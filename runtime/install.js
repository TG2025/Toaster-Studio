// Sends an app to a Playdeck over USB. Chrome and Edge on a computer. The other side is firmware/src/main.cpp.
//   var deck = await PlaydeckUsb.connect();          // from a click; the browser shows its list of devices
//   if (!deck.version) ...                           // no Studio on it yet: install the firmware first
//   await deck.install({ id, name, code, usesKeys }, function (part) {});
//   await deck.close();
// For live data, before install(): deck.live(address, pass, line), deck.networks(), deck.wifi(name, password), deck.online(), and
// install({ ..., setup: {...} }) with what the person filled in. After it, deck.onLine gets what the Playdeck says by itself:
// "@data <number> <ok, the error or memory> <free memory> <least ever free>" for each answer from the internet, and "@stopped ...".
(function (root) {
  function crc32(b) {
    var c = ~0;
    for (var i = 0; i < b.length; i++) { c ^= b[i]; for (var k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return (~c >>> 0).toString(16);
  }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function text(s) { return b64(new TextEncoder().encode(s)); }
  function appId(name) { return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-$/, '') || 'app'; }

  function Deck(port) { this.port = port; this.lines = []; this.wake = null; this.version = ''; this.onLine = null; }
  function unb64(s) { return new TextDecoder().decode(Uint8Array.from(atob(s || ''), function (c) { return c.charCodeAt(0); })); }
  Deck.prototype = {
    open: async function () {
      await this.port.open({ baudRate: 115200, bufferSize: 4096 });
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();
      this.read();
      // Music and Playdeck AI don't know this question, so silence means: no Studio.
      for (var i = 0; i < 3 && !this.version; i++) {
        try { this.version = (await this.ask('hello', 700, /^@studio /)).split(' ')[1]; } catch (e) { if (e.code !== 'silent') throw e; }
      }
      if (this.version) await this.ask('time ' + Math.floor(Date.now() / 1000) + ' ' + -new Date().getTimezoneOffset());
    },
    read: async function () {
      var rest = '', dec = new TextDecoder();
      try {
        for (;;) {
          var r = await this.reader.read();
          if (r.done) break;
          rest += dec.decode(r.value, { stream: true });
          var parts = rest.split('\n'); rest = parts.pop().slice(-2000);
          for (var i = 0; i < parts.length; i++) this.line(parts[i].trim());
        }
      } catch (e) { /* unplugged */ }
      this.gone = true;
      if (this.wake) this.wake();
    },
    line: function (s) {
      if (s[0] !== '@') return;
      if (/^@(ok|error|studio)/.test(s)) { this.lines.push(s); if (this.wake) this.wake(); } else if (this.onLine) this.onLine(s);
    },
    ask: async function (command, wait, want) {
      if (this.gone) throw new Error('The Playdeck was unplugged.');
      this.lines = [];
      await this.writer.write(new TextEncoder().encode(command + '\n'));
      var end = Date.now() + (wait || 4000), me = this;
      while (Date.now() < end) {
        var got = this.lines.shift();
        if (got && want && want.test(got)) return got;
        if (got && !want) { if (/^@error/.test(got)) throw new Error(got.slice(7)); return got; }
        if (this.gone) throw new Error('The Playdeck was unplugged.');
        if (!got) await new Promise(function (done) { me.wake = done; setTimeout(done, 100); });
      }
      var e = new Error('The Playdeck didn\u2019t answer.'); e.code = 'silent'; throw e;
    },
    install: async function (app, progress) {
      var code = new TextEncoder().encode(app.code), id = app.id || appId(app.name);
      if (app.setup) {
        var values = new TextEncoder().encode(JSON.stringify(app.setup));
        await this.ask(['conf', id, values.length, crc32(values)].join(' '));
        await this.data(values);
      }
      await this.ask(['put', id, code.length, crc32(code), app.usesKeys ? 1 : 0, text(app.name)].join(' '));
      await this.data(code, progress);
      return id;
    },
    data: async function (bytes, progress) {
      for (var i = 0; i < bytes.length; i += 384) {
        await this.ask('d ' + b64(bytes.subarray(i, i + 384)));
        if (progress) progress(Math.min(1, (i + 384) / bytes.length));
      }
      await this.ask('end', 10000);
    },
    live: function (address, pass, line) { return this.ask('live ' + address + ' ' + pass + ' ' + line); },
    collect: async function (command, wait, want) {
      var got = [], before = this.onLine;
      this.onLine = function (s) { if (want.test(s)) got.push(s.split(' ')); };
      try { await this.ask(command, wait); } finally { this.onLine = before; }
      return got;
    },
    // The networks the Playdeck can see, strongest first: [{ name, locked }]
    networks: async function () {
      var seen = {};
      return (await this.collect('scan', 15000, /^@wifi /)).map(function (l) { return { signal: +l[1], locked: l[2] === '1', name: unb64(l[3]) }; })
        .sort(function (a, b) { return b.signal - a.signal; }).filter(function (n) { return n.name && !seen[n.name] && (seen[n.name] = 1); });
    },
    // { state: 'none' | 'ok' | 'failed', name }. Waits while the Playdeck connects.
    online: async function (wait) {
      for (var end = Date.now() + (wait || 20000), since = 0, r = { state: 'none', name: '' }; ;) {
        var l = (await this.collect('net', 4000, /^@net /))[0];
        if (l) r = { state: l[1], name: unb64(l[3]) };
        if (r.state === 'ok' || r.state === 'none') return r;
        if (r.state !== 'failed') since = 0; else since = since || Date.now();
        if (Date.now() > end || (since && Date.now() - since > 8000)) return { state: 'failed', name: r.name };
        await new Promise(function (d) { setTimeout(d, 700); });
      }
    },
    menu: function () { return this.ask('menu'); },
    run: function (id) { return this.ask('run ' + id, 10000); },
    wifi: function (name, password) { return this.ask('wifi ' + text(name) + (password ? ' ' + text(password) : '')); },
    close: async function () {
      try { await this.reader.cancel(); this.reader.releaseLock(); this.writer.releaseLock(); await this.port.close(); } catch (e) { /* already gone */ }
    }
  };
  root.PlaydeckUsb = {
    supported: function () { return !!(root.navigator && navigator.serial); },
    connect: async function (port) {
      var d = new Deck(port || await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x303a }] }));
      await d.open();
      return d;
    },
    appId: appId, crc32: crc32, Deck: Deck
  };
})(typeof self !== 'undefined' ? self : globalThis);
