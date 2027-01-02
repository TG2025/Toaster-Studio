// Makes the pictures in examples/shots for the library: node tools/shots.js
// A list for each app: 'k1' to 'k4' a key, 'turn' or 'back' the knob, 'press' the knob, a number to let that many milliseconds pass.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), at = (p) => path.join(__dirname, '..', p);
['fonts', 'icons', 'net', 'runtime'].forEach((f) => require(at(`runtime/${f}.js`)));
const DO = JSON.parse(fs.readFileSync(at('examples/shots/moments.json'), 'utf8'));
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o; };
function png(rgba, w, h) {
  const raw = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let i = 0; i < 3; i++) raw[y * (w * 3 + 1) + 1 + x * 3 + i] = rgba[(y * w + x) * 4 + i];
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const [id, steps] of Object.entries(DO)) {
  const deck = PlaydeckRuntime.create({ clock: () => new Date(2027, 0, 4, 9, 41, 30), keys() {} }); deck.load(fs.readFileSync(at(`examples/${id}.js`), 'utf8'));
  const wait = (ms) => { for (; ms > 0; ms -= 40) deck.frame(40); }; wait(1600);
  for (const s of steps) { if (typeof s === 'number') wait(s); else if (s === 'press') deck.press(); else if (s === 'turn' || s === 'back') deck.turn(s === 'turn' ? 1 : -1); else { deck.key(+s[1], true); wait(80); deck.key(+s[1], false); } if (typeof s !== 'number') wait(40); }
  fs.writeFileSync(at(`examples/shots/${id}.png`), png(deck.picture(), 320, 240));
}
