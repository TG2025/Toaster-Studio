// Copies the function in runtime/net.js into the firmware, without comments and extra spaces.   node tools/net.js [--check]
const fs = require('fs'), path = require('path'), out = path.join(__dirname, '../firmware/src/studio_net.h');
require('../runtime/net.js');
const code = '(' + PLAYDECK_NET.toString().split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).join('\n') + ')';
const text = '// Made by tools/net.js from runtime/net.js. Don\'t edit.\n#pragma once\n\nstatic const char STUDIO_NET[] = R"js(' + code + ')js";\n';
if (process.argv[2] === '--check') process.exit(fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text ? 0 : 1);
fs.writeFileSync(out, text);
