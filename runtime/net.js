// net.* and setup.*: live data for apps, and what the person filled in or connected. Documented in workflow/app-api.md.
//
// The preview runs this file as it is. The device runs the same text: `node tools/net.js` copies the function below into
// firmware/src/studio_net.h. So: old-style JavaScript, no browser features. Run `node test/run.js` after a change.
//
// Nothing here goes online by itself. A request is handed to the host as one line of JSON, the host passes it on to the
// Live server, and done() brings the answer back. A key or password is never in the app's hands: the app writes {key} and
// only the Live server can fill that in, for the one website the key belongs to.
(function (root) {
  root.PLAYDECK_NET = function (send, now, touched, saved, samples) {
    var jobs = [], last = 0, sent = 0, values = saved && typeof saved === 'object' ? saved : {};
    function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function secret(v) { return !!v && typeof v === 'object' && typeof v.$ === 'string'; }
    // Fills in {city.lat} and the like. Keys stay as they are and are remembered in used. Nothing filled in yet: missing.
    function fill(s, used, plain) {
      return String(s).replace(/\{([A-Za-z][\w]*)((?:\.\w+)*)\}/g, function (all, name, path) {
        if (!own(values, name)) { used.missing = true; return all; }
        var v = values[name], p = path.split('.'), i;
        if (secret(v)) { used.keys[name] = v.$; return all; }
        for (i = 1; i < p.length; i++) v = v === null || v === undefined ? v : v[p[i]];
        if (v === null || v === undefined) { used.missing = true; return all; }
        return plain ? String(v) : encodeURIComponent(String(v));
      });
    }
    function add(method, url, o, fn) {
      var used = { keys: {}, missing: false }, r = { m: method }, h, k;
      o = o || {}; url = String(url);
      if (!/^https:\/\/[^\/\s]+/.test(url) && !/^\{\w+\}$/.test(url)) throw new TypeError('net needs a full address that starts with https://');
      if (fn && typeof fn !== 'function') throw new TypeError('net needs a function for the answer');
      if (jobs.length >= 6) throw new RangeError('net can do 6 things at the same time, use net.stop() or a longer every');
      r.u = fill(url, used);
      if (o.headers) { h = {}; for (k in o.headers) if (own(o.headers, k)) h[k] = fill(o.headers[k], used, true); r.h = h; }
      if (o.body !== undefined) r.b = typeof o.body === 'string' ? fill(o.body, used, true) : o.body;
      if (o.as) r.as = String(o.as);
      if (o.list !== undefined) r.list = String(o.list);
      if (o.take) r.take = o.take;
      if (o.pick) r.pick = o.pick;
      r.keys = used.keys;
      r = JSON.stringify(r);
      if (r.length > 6000) throw new RangeError('this request is too long');
      jobs.push({ id: ++last, text: r, fn: fn, every: o.every ? Math.max(15, Number(o.every) || 60) * 1000 : 0, due: 0, busy: false, missing: used.missing, sample: samples ? o.sample : undefined });
      return last;
    }
    function find(id) { for (var i = 0; i < jobs.length; i++) if (jobs[i].id === id) return i; return -1; }
    return {
      net: {
        get: function (url, o, fn) { if (typeof o === 'function') { fn = o; o = {}; } return add('GET', url, o, fn); },
        // Changes something somewhere, so only while the person presses or turns.
        send: function (method, url, o, fn) {
          method = String(method).toUpperCase();
          if (typeof o === 'function') { fn = o; o = {}; }
          if (!/^(POST|PUT|PATCH|DELETE)$/.test(method)) throw new TypeError('net.send needs POST, PUT, PATCH or DELETE');
          if (!touched()) throw new Error('net.send only works inside key(), keyUp(), turn() or press()');
          if (o && o.every) throw new TypeError('net.send can not repeat');
          return add(method, url, o, fn);
        },
        stop: function (id) { var i = find(id); if (i >= 0) jobs.splice(i, 1); }
      },
      setup: {
        get: function (name, start) { return !own(values, name) ? start : secret(values[name]) ? true : JSON.parse(JSON.stringify(values[name])); },
        has: function (name) { return own(values, name); }
      },
      tick: function () {
        for (var i = 0, t = now(), list = jobs.slice(); i < list.length; i++) {
          var j = list[i];
          if (j.busy || t < j.due || (sent && t - sent < 200)) continue;
          j.busy = true; sent = t || 1;
          if (samples && (j.missing || samples === 'only')) this.done(j.id, j.sample === undefined ? { error: 'setup' } : { data: j.sample });
          else if (j.missing) this.done(j.id, { error: 'setup' });
          else send(j.id, j.text);
        }
      },
      // error is one of: setup, key, offline, busy, notfound, empty, failed
      done: function (id, a) {
        var i = find(id), j = jobs[i];
        if (!j) return;
        j.busy = false;
        if (j.every) j.due = now() + (a.error === 'offline' ? 8000 : a.error && a.error !== 'setup' ? Math.min(j.every, 30000) : j.every); else jobs.splice(i, 1);
        if (j.fn) { if (a.error) j.fn(null, String(a.error)); else j.fn(samples ? JSON.parse(JSON.stringify(a.data)) : a.data, ''); }
      }
    };
  };
})(typeof self !== 'undefined' ? self : globalThis);
