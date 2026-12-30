// Runs every example, and some broken apps, on both engines: the device's (C++) and the browser preview's (JavaScript).
//   node test/run.js        needs g++ and gcc
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), fw = path.join(root, 'firmware'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
require('../runtime/fonts.js'); require('../runtime/icons.js'); require('../runtime/runtime.js');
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
const device = (file, keys) => { const r = spawnSync(bin, [file, events, keys ? '1' : '0'], { maxBuffer: 1 << 28 }); return { shots: r.stdout, notes: r.stderr.toString(), ok: r.status === 0 }; };

// The same chance on both engines.
const seed = 'var chance = (function () { var s = 7; return function () { s = s * 16807 % 2147483647; return s / 2147483647; }; })();\n';
const apps = fs.readdirSync(path.join(__dirname, '../examples')).filter((f) => f.endsWith('.js')).map((f) => path.join(__dirname, '../examples', f)).concat([path.join(__dirname, 'drawing.js')]);
for (const source of apps) {
  const name = path.basename(source), code = seed + fs.readFileSync(source, 'utf8').replace(/Math\.random/g, 'chance'), file = path.join(tmp, 'app.js');
  fs.writeFileSync(file, code);
  const d = device(file, true), pressed = [];
  const deck = PlaydeckRuntime.create({ clock: () => new Date(2026, 11, 26, 9, 41, 30), keys: (k, w) => pressed.push(`keys ${k} ${w}`) });
  let shot = 0, worst = 0;
  deck.load(code);
  for (const line of script) {
    const [what, a, b] = line.split(' ');
    if (what === 'frame') deck.frame(+a); else if (what === 'key') deck.key(+a, b === '1'); else if (what === 'turn') deck.turn(+a); else if (what === 'press') deck.press();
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
const denied = path.join(tmp, 'denied.js'); fs.writeFileSync(denied, 'app({key:function(){keys.send("a")},draw:function(){}})');
say(/may not press keys/.test(device(denied, false).notes), 'device refuses keys without permission');
[['modern code', 'const f = () => 1;\napp({ draw() {} });', /line 1/], ['a mistake after a press', 'app({draw:function(){},key:function(){\nnope();}})', /nope/], ['text off the screen', 'app({draw:function(){screen.text("This sentence is far too long to fit on the screen",0,0,40)}})', /too wide/]].forEach(([n, code, re]) => { const c = check.run(code); say(!c.ok && re.test(c.message), `check finds ${n}: ${c.message}`); });
fs.rmSync(tmp, { recursive: true });
process.exit(failed ? 1 : 0);
