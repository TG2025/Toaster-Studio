// Runs every example, and some broken apps, on both engines: the device's (C++) and the browser preview's (JavaScript).
//   node test/run.js        needs g++ and gcc
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), fw = path.join(root, 'firmware'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
require('../runtime/fonts.js'); require('../runtime/icons.js'); require('../runtime/net.js'); require('../runtime/runtime.js');
const check = require('../workflow/check.js');

const duk = path.join(fw, 'lib/duktape/src'), obj = path.join(tmp, 'duktape.o'), bin = path.join(tmp, 'host');
execFileSync('gcc', ['-O1', '-w', '-c', path.join(duk, 'duktape.c'), '-o', obj]);
execFileSync('g++', ['-std=c++17', '-O1', '-Wall', '-I', duk, path.join(__dirname, 'host.cpp'), path.join(fw, 'src/studio_engine.cpp'), obj, '-o', bin, '-lm']);

const script = [];
const play = (n) => { for (let i = 0; i < n; i++) script.push('frame 40'); };
play(3); script.push('shot', 'turn 1', 'turn 1', 'turn -1', 'turn 1'); play(5); script.push('shot', 'press'); play(40); script.push('shot');
[1, 2, 3, 4].forEach((k) => { script.push(`key ${k} 1`); play(3); script.push('shot', `key ${k} 0`); play(3); });
script.push('press'); play(30); script.push('shot');
const events = path.join(tmp, 'events.txt'); fs.writeFileSync(events, script.join('\n'));

// The two round a little differently, so an edge may be one shade off.
const far = (a, b) => Math.abs((a >> 11) - (b >> 11)) > 5 || Math.abs((a >> 5 & 63) - (b >> 5 & 63)) > 10 || Math.abs((a & 31) - (b & 31)) > 5;
let failed = 0;
const say = (ok, text) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + text); };
const device = (file, keys, setup, answers) => { const r = spawnSync(bin, [file, events, keys ? '1' : '0', setup || '', answers || ''], { maxBuffer: 1 << 28 }); return { shots: r.stdout, notes: r.stderr.toString(), ok: r.status === 0 }; };

// The same chance on both engines.
const seed = 'var chance = (function () { var s = 7; return function () { s = s * 16807 % 2147483647; return s / 2147483647; }; })();\n';
const apps = fs.readdirSync(path.join(__dirname, '../examples')).filter((f) => f.endsWith('.js')).map((f) => path.join(__dirname, '../examples', f)).concat([path.join(__dirname, 'drawing.js')]);
for (const source of apps) {
  const name = path.basename(source), code = seed + fs.readFileSync(source, 'utf8').replace(/Math\.random/g, 'chance'), file = path.join(tmp, 'app.js');
  fs.writeFileSync(file, code);
  // Live data: both get the app's own example data as the answer, one frame after they asked.
  const samples = {}, real = PLAYDECK_NET;
  PLAYDECK_NET = (...a) => { const l = real(...a), get = l.net.get; l.net.get = (u, o, fn) => { const id = get(u, o, fn); samples[id] = JSON.stringify({ data: o.sample }); return id; }; return l; };
  // Played for a moment, so that questions asked after an earlier answer are known too.
  const once = PlaydeckRuntime.create({}), first = once.load(code), values = {};
  for (let i = 0; i < 60; i++) once.frame(40);
  for (const s of first.setup) values[s.id] = s.type === 'place' ? { name: 'Amsterdam', lat: 52.37, lon: 4.9 } : /key|link|account/.test(s.type) ? { $: 'sealed' } : s.start === undefined ? '1' : s.start;
  const setup = JSON.stringify(values), answers = path.join(tmp, 'answers.txt'), asked = []; fs.writeFileSync(answers, Object.keys(samples).map((k) => k + ' ' + samples[k]).join('\n'));
  const d = device(file, true, setup, answers), pressed = [];
  const deck = PlaydeckRuntime.create({ clock: () => new Date(2026, 11, 26, 9, 41, 30), keys: (k, w) => pressed.push(`keys ${k} ${w}`), net: (id) => asked.push(id) });
  let shot = 0, worst = 0;
  deck.load(code, '', setup); PLAYDECK_NET = real;
  for (const line of script) {
    const [what, a, b] = line.split(' ');
    if (what === 'frame') { deck.frame(+a); while (asked.length) { const id = asked.shift(); deck.reply(id, JSON.parse(samples[id])); } } else if (what === 'key') deck.key(+a, b === '1'); else if (what === 'turn') deck.turn(+a); else if (what === 'press') deck.press();
    else { let n = 0; for (let i = 0, at = shot++ * 153600; i < 76800; i++) if (far(d.shots.readUInt16LE(at + 2 * i), deck.palette[deck.buffer[i]])) n++; worst = Math.max(worst, n); }
  }
  const same = d.notes.split('\n').filter((l) => l.startsWith('keys')).join() === pressed.join();
  say(d.ok && worst < 80 && same, `${name}: ${shot} screens, at most ${worst} of 76800 pixels differ, ${d.notes.split('\n').filter((l) => /heap|error/.test(l)).join(' ')}`);
  const c = check.run(fs.readFileSync(source, 'utf8'));
  say(c.ok, `${name}: passes the check before preview${c.ok ? '' : ': ' + c.message}`);
}

const bad = {
  'a loop that never ends': ['app({draw:function(){while(true){}}})', /stuck/],
  'eating all memory': ['var a=[];app({draw:function(){while(true)a.push([1,2,3,4])}})', /alloc|memory|stuck/i],
  'a mistake': ['app({draw:function(){\nscreen.clear();\nfoo.bar();\n}})', /line 3: .*foo/],
  'no app': ['var x=1;', /never calls app/],
  'no draw': ['app({name:"x"})', /draw/],
  'a wrong color': ['app({draw:function(){screen.clear("tomato")}})', /unknown color tomato/],
  'keys outside a press': ['app({draw:function(){keys.send("cmd+q")}})', /only work inside/],
  'too much to remember': ['app({draw:function(){store.set("a",new Array(3000).join("x"))}})', /store is full/]
};
for (const k of Object.keys(bad)) {
  const file = path.join(tmp, 'bad.js'); fs.writeFileSync(file, bad[k][0]);
  const d = device(file, true);
  say(!d.ok && bad[k][1].test(d.notes) && !/Aborted|terminate/.test(d.notes), `device stops ${k}: ${d.notes.split('\n')[0]}`);
}
// Live data: the same requests and the same answers on both engines.
say(spawnSync('node', [path.join(__dirname, '../tools/net.js'), '--check']).status === 0, 'firmware/src/studio_net.h is the same as runtime/net.js');
{
  const code = `var log2 = [], n = 0;
app({ setup: [], start: function () {
  net.get('https://a.example/q?s={stock}&k={key}', { every: 60, headers: { A: 'Bearer {key}' }, pick: { p: 'c' }, sample: { p: 1 } }, function (d, e) { log('quote ' + JSON.stringify(d) + ' ' + e); });
  net.get('https://b.example/{city.lat}', function (d, e) { log('weather ' + JSON.stringify(d) + ' ' + e); });
  net.get('https://c.example/{nothing}', { sample: 5 }, function (d, e) { log('missing ' + d + ' ' + e); });
  log('has ' + setup.has('key') + setup.has('zip') + setup.get('key') + setup.get('zip', 'x') + JSON.stringify(setup.get('city')));
}, key: function (n) { net.send('post', 'https://a.example/do', { body: { n: n } }, function (d, e) { log('sent ' + JSON.stringify(d) + ' ' + e); }); },
draw: function () { screen.clear(); } });`;
  const values = JSON.stringify({ stock: 'BRK B', key: { $: 'sealed' }, city: { name: 'Zwolle', lat: 52.5 } }), file = path.join(tmp, 'net.js'), ev = path.join(tmp, 'net.txt');
  const steps = ['frame 40', 'reply 1 {"data":{"p":212.5}}', ...Array(8).fill('frame 40'), 'reply 2 {"error":"offline"}', ...Array(8).fill('frame 40'), 'key 1 1', ...Array(8).fill('frame 40'), 'reply 4 nonsense', ...Array(700).fill('frame 100'), 'reply 1 {"data":null}'];
  fs.writeFileSync(file, code); fs.writeFileSync(ev, steps.join('\n'));
  const r = spawnSync(bin, [file, ev, '1', values]), one = r.stderr.toString().split('\n').filter((l) => /^(net|log)/.test(l));
  const two = [], deck = PlaydeckRuntime.create({ log: (t) => two.push('log ' + t), net: (id, t) => two.push(`net ${id} ${t}`) });
  deck.load(code, '', values);
  for (const s of steps) { const [w, a, ...b] = s.split(' '); if (w === 'frame') deck.frame(+a); else if (w === 'key') deck.key(+a, true); else { let x; try { x = JSON.parse(b.join(' ')); } catch { x = { error: 'failed' }; } deck.reply(+a, x); } }
  const other = two.map((l) => l.replace('missing 5 ', 'missing null setup'));   // the preview shows the example, the device says what is missing
  say(r.status === 0 && one.join('\n') === other.join('\n') && one.length === 10, 'live data is the same on both engines' + (one.join() === other.join() ? ', ' + one.length + ' notes' : '\n' + one.join('\n') + '\n--\n' + other.join('\n')));
  if (process.argv[2]) console.log(one.join('\n'));
}
[['changing something without a press', 'app({draw:function(){net.send("POST","https://a.example",{})}})', /only works inside/], ['an unsafe address', 'app({start:function(){net.get("http://a.example",{},function(){})},draw:function(){}})', /https/], ['a mistake in an answer', 'app({start:function(){net.get("https://a.example",{sample:1},function(d){d.x.y()})},draw:function(){}})', /while/], ['no internet not handled', 'app({start:function(){net.get("https://a.example",{sample:{x:1}},function(d){d.x++})},draw:function(){}})', /no internet/], ['a key without a website', 'app({setup:[{id:"k",type:"key",label:"Key"}],draw:function(){}})', /host/], ['a setup step nobody made', 'app({draw:function(){setup.get("city")}})', /no step/]].forEach(([n, code, re]) => { const c = check.run(code); say(!c.ok && re.test(c.message), `check finds ${n}: ${c.message}`); });

const denied = path.join(tmp, 'denied.js'); fs.writeFileSync(denied, 'app({key:function(){keys.send("a")},draw:function(){}})');
say(/may not press keys/.test(device(denied, false).notes), 'device refuses keys without permission');
[['modern code', 'const f = () => 1;\napp({ draw() {} });', /line 1/], ['a mistake after a press', 'app({draw:function(){},key:function(){\nnope();}})', /nope/], ['text off the screen', 'app({draw:function(){screen.text("This sentence is far too long to fit on the screen",0,0,40)}})', /too wide/]].forEach(([n, code, re]) => { const c = check.run(code); say(!c.ok && re.test(c.message), `check finds ${n}: ${c.message}`); });
fs.rmSync(tmp, { recursive: true });
process.exit(failed ? 1 : 0);
