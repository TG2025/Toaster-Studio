#!/usr/bin/env python3
"""Makes the screen fonts and icons, once for the browser preview and once for the device, so both draw the same.

  python3 tools/assets.py Inter.ttf phosphor/assets

  Inter (SIL Open Font License): https://github.com/google/fonts/tree/main/ofl/inter
  Phosphor Icons (MIT):          npm pack @phosphor-icons/core
Writes runtime/fonts.js, runtime/icons.js, firmware/src/studio_fonts.h and firmware/src/studio_icons.h.
"""
import base64, io, json, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LEVELS = 7  # a pixel of text is one of eight shades: 0 is see-through, 7 is solid

# size: (ascent, weight, extra space between letters, characters)
ALL = ''.join(chr(c) for c in range(32, 127))
BIG = '0123456789:.,-+%/ '
SIZES = {9: (7, 600, 0, ALL), 12: (9, 600, 0, ALL), 14: (11, 600, 0, ALL), 18: (13, 600, 0, ALL), 24: (18, 600, 0, ALL),
         32: (25, 700, 0, ALL), 40: (31, 700, 0, ALL), 56: (44, 700, -1, ALL), 72: (57, 700, -1, ALL), 96: (76, 700, -2, BIG)}

ICONS = {  # our name: Phosphor's name, solid unless it says bold
  'play': 0, 'pause': 0, 'stop': 0, 'record': 0, 'next': 'skip-forward', 'previous': 'skip-back', 'forward': 'fast-forward', 'rewind': 0, 'shuffle': 'shuffle:bold', 'repeat': 'repeat:bold',
  'volume': 'speaker-high', 'volume-low': 'speaker-low', 'mute': 'speaker-slash', 'mic': 'microphone', 'mic-off': 'microphone-slash', 'music': 'music-notes', 'headphones': 0, 'radio': 0, 'metronome': 0, 'guitar': 0, 'piano': 'piano-keys', 'waveform': 'waveform:bold', 'sliders': 'sliders-horizontal', 'loop': 'repeat:bold',
  'video': 'video-camera', 'video-off': 'video-camera-slash', 'phone': 0, 'phone-off': 'phone-disconnect', 'chat': 'chat-circle-dots', 'hand': 'hand-palm', 'screen-share': 'screencast', 'users': 0, 'user': 0,
  'timer': 0, 'clock': 0, 'alarm': 0, 'hourglass': 'hourglass-medium', 'calendar': 'calendar-blank', 'bell': 0,
  'coffee': 0, 'tea': 'tea-bag', 'water': 'drop', 'leaf': 0, 'flower': 'flower-lotus', 'wine': 0, 'beer': 'beer-stein', 'pizza': 0, 'cookie': 0, 'egg': 0, 'bread': 0, 'carrot': 0, 'food': 'fork-knife', 'cake': 0, 'bowl': 'bowl-food', 'apple': 'orange',
  'sun': 0, 'moon': 'moon', 'night': 'moon-stars', 'cloud': 0, 'rain': 'cloud-rain', 'snow': 'snowflake:bold', 'lightning': 0, 'fire': 'fire', 'wind': 'wind:bold', 'thermometer': 0, 'tree': 'tree-evergreen', 'plant': 'potted-plant', 'mountains': 0, 'waves': 'waves:bold',
  'heart': 0, 'smile': 'smiley', 'sad': 'smiley-sad', 'brain': 0, 'bed': 0, 'walk': 'person-simple-walk', 'run': 'person-simple-run', 'bike': 'bicycle', 'barbell': 0, 'yoga': 'person-simple-tai-chi', 'pill': 0, 'eye': 0, 'heartbeat': 0,
  'briefcase': 0, 'laptop': 0, 'desktop': 0, 'keyboard': 0, 'mouse': 0, 'code': 'code:bold', 'terminal': 'terminal-window', 'folder': 0, 'file': 0, 'note': 0, 'pencil': 'pencil-simple', 'book': 'book-open', 'mail': 'envelope', 'send': 'paper-plane-tilt', 'idea': 'lightbulb', 'target': 'target:bold', 'trophy': 0, 'medal': 0, 'star': 0, 'flag': 0, 'chart': 'chart-bar', 'trend': 'trend-up:bold', 'coin': 'coin', 'coins': 0, 'wallet': 0, 'savings': 'piggy-bank', 'cart': 'shopping-cart', 'gift': 0, 'list': 'list-checks:bold',
  'rocket': 0, 'plane': 'airplane', 'car': 0, 'train': 0, 'boat': 'sailboat', 'home': 'house', 'pin': 'map-pin', 'globe': 'globe-hemisphere-west', 'key': 0, 'lock': 0, 'unlock': 'lock-open', 'shield': 0, 'gear': 0, 'wrench': 0, 'hammer': 0, 'scissors': 0, 'copy': 0, 'paste': 'clipboard', 'save': 'floppy-disk', 'trash': 0, 'undo': 'arrow-u-up-left:bold', 'redo': 'arrow-u-up-right:bold', 'reset': 'arrow-counter-clockwise:bold', 'search': 'magnifying-glass:bold',
  'plus': 'plus:bold', 'minus': 'minus:bold', 'check': 'check:bold', 'close': 'x:bold', 'up': 'arrow-up:bold', 'down': 'arrow-down:bold', 'left': 'arrow-left:bold', 'right': 'arrow-right:bold', 'power': 'power:bold', 'wifi': 'wifi-high', 'bluetooth': 'bluetooth:bold', 'battery': 'battery-high', 'plug': 0, 'question': 0, 'warning': 0, 'info': 0, 'like': 'thumbs-up', 'dislike': 'thumbs-down',
  'dice': 'dice-five', 'dice1': 'dice-one', 'dice2': 'dice-two', 'dice3': 'dice-three', 'dice4': 'dice-four', 'dice5': 'dice-five', 'dice6': 'dice-six', 'game': 'game-controller', 'sword': 0, 'skull': 0, 'ghost': 0, 'alien': 0, 'robot': 0, 'cat': 0, 'dog': 0, 'bird': 0, 'fish': 0, 'paw': 'paw-print', 'bug': 0, 'crown': 0, 'diamond': 'sketch-logo', 'planet': 0, 'sparkle': 0, 'confetti': 0, 'balloon': 0, 'palette': 0, 'brush': 'paint-brush', 'image': 0, 'camera': 0, 'film': 'film-strip', 'tv': 'television', 'ticket': 0, 'tag': 0, 'puzzle': 'puzzle-piece', 'cube': 0, 'spade': 0, 'club': 0, 'lamp': 0, 'door': 0, 'bicycle': 'bicycle', 'umbrella': 0, 'shirt': 't-shirt', 'graduation': 'graduation-cap', 'megaphone': 0, 'hashtag': 'hash:bold', 'handshake': 0, 'baby': 0, 'ball': 'basketball', 'soccer': 'soccer-ball'
}


def face(path, weight, size):
    f = TTFont(path)
    f = instantiateVariableFont(f, {'wght': weight, 'opsz': 32 if size >= 24 else 14 if size <= 14 else 20})
    # Digits of equal width, so a running timer doesn't shake, and a colon halfway up the digits of a big clock.
    swap = {}
    for rec in f['GSUB'].table.FeatureList.FeatureRecord:
        if rec.FeatureTag in ('tnum', 'case'):
            for i in rec.Feature.LookupListIndex:
                for st in f['GSUB'].table.LookupList.Lookup[i].SubTable:
                    st = getattr(st, 'ExtSubTable', st)
                    m = getattr(st, 'mapping', {})
                    if rec.FeatureTag == 'tnum': swap.update({k: v for k, v in m.items() if k in names('0123456789', f)})
                    elif size >= 32: swap.update({k: v for k, v in m.items() if k in names(':-+', f)})
    for t in f['cmap'].tables:
        for c, g in list(t.cmap.items()):
            if g in swap: t.cmap[c] = swap[g]
    b = io.BytesIO(); f.save(b); b.seek(0)
    return ImageFont.truetype(b, size, layout_engine=ImageFont.Layout.BASIC)


def names(chars, f):
    cmap = f.getBestCmap()
    return {cmap[ord(c)] for c in chars}


def font(path, size):
    ascent, weight, space, chars = SIZES[size]
    ft, glyphs, bits = face(path, weight, size), [], []
    for c in ALL:
        if c not in chars: glyphs.append((0, 0, 0, 0, 0, 0)); continue
        im = Image.new('L', (size * 3, size * 3)); ImageDraw.Draw(im).text((size, size * 2), c, font=ft, fill=255, anchor='ls')
        # A little fuller than plain coverage: light text on black looks thin otherwise.
        im = im.point(lambda v: min(LEVELS, int((v / 255) ** 0.8 * LEVELS + 0.5)))
        box = im.getbbox(); adv = int(ft.getlength(c) + 0.5) + (space if c != ' ' else 0)
        if not box: glyphs.append((0, 0, adv, 0, 0, len(bits) // 2)); continue
        g = im.crop(box); px = list(g.tobytes())
        glyphs.append((g.width, g.height, adv, box[0] - size, box[1] - size * 2, len(bits) // 2))
        bits += px + [0] * (len(px) % 2)
    return {'ascent': ascent, 'glyphs': glyphs, 'bits': bytes(bits[i] << 4 | bits[i + 1] for i in range(0, len(bits), 2))}


class Flat(BasePen):
    """Curves become short lines on a grid of 256 by 256."""
    def __init__(self): super().__init__(None); self.out = []
    def _moveTo(self, p): self.out.append([p])
    def _lineTo(self, p): self.out[-1].append(p)
    def _curveToOne(self, a, b, c):
        p = self._getCurrentPoint(); n = max(1, min(12, int((sum(abs(u[i] - v[i]) for u, v in ((p, a), (a, b), (b, c)) for i in (0, 1))) ** 0.5 / 2.2 + 0.5)))
        for k in range(1, n + 1):
            t = k / n; s = 1 - t
            self.out[-1].append(tuple(s**3 * p[i] + 3 * s * s * t * a[i] + 3 * s * t * t * b[i] + t**3 * c[i] for i in (0, 1)))
    def _closePath(self): pass
    def _endPath(self): pass


def icon(folder, ours, theirs):
    n, style = ((theirs or ours) + ':fill').split(':')[:2]
    svg = open(f'{folder}/{style}/{n}-{style}.svg').read()
    pen = Flat()
    for d in re.findall(r'<path[^>]* d="([^"]+)"|<path d="([^"]+)"', svg): parse_path(d[0] or d[1], pen)
    for tag in re.findall(r'<(?:circle|rect|polygon|line|ellipse|polyline)[^>]*>', svg):
        if 'fill="none"' not in tag: raise SystemExit(f'{ours}: {tag} is not a path')
    out = bytearray()
    paths = []
    for c in pen.out:
        q = []
        for x, y in c:
            p = (max(0, min(255, int(x + 0.5))), max(0, min(255, int(y + 0.5))))
            if not q or q[-1] != p: q.append(p)
        if len(q) > 1 and q[0] == q[-1]: q.pop()
        if len(q) > 2: paths.append(q)
    out.append(len(paths))
    for q in paths:
        out += len(q).to_bytes(2, 'little')
        for p in q: out += bytes(p)
    return bytes(out)


def c_bytes(b): return '\n'.join(','.join(str(v) for v in b[i:i + 40]) + ',' for i in range(0, len(b), 40))


def main():
    inter, folder = sys.argv[1:3]
    fonts = {s: font(inter, s) for s in SIZES}
    icons = {k: icon(folder, k, v) for k, v in sorted(ICONS.items())}
    js = {str(s): {'ascent': f['ascent'], 'glyphs': [v for g in f['glyphs'] for v in g], 'bits': base64.b64encode(f['bits']).decode()} for s, f in fonts.items()}
    with open(f'{ROOT}/runtime/fonts.js', 'w') as o:
        o.write('// Made by tools/assets.py: Inter (SIL Open Font License 1.1), eight shades a pixel, characters 0x20 to 0x7e.\n// Each glyph: width, height, advance, x, y, where its pixels start.\n')
        o.write('(typeof self !== "undefined" ? self : globalThis).PLAYDECK_FONTS = ' + json.dumps(js, separators=(',', ':')) + ';\n')
    with open(f'{ROOT}/runtime/icons.js', 'w') as o:
        o.write('// Made by tools/assets.py: Phosphor Icons (MIT), outlines on a grid of 256 by 256.\n')
        o.write('(typeof self !== "undefined" ? self : globalThis).PLAYDECK_ICONS = ' + json.dumps({k: base64.b64encode(v).decode() for k, v in icons.items()}, separators=(',', ':')) + ';\n')
    with open(f'{ROOT}/firmware/src/studio_fonts.h', 'w') as o:
        o.write('// Made by tools/assets.py, together with runtime/fonts.js: Inter (SIL Open Font License 1.1), two pixels a byte, 0 to 7.\n#pragma once\n#include <stdint.h>\n\n')
        o.write('struct StudioGlyph { uint32_t at; uint8_t w, h, advance; int8_t x, y; };\nstruct StudioFont { uint8_t size, ascent; const uint8_t* bits; const StudioGlyph* glyphs; };\n\n')
        for s, f in fonts.items():
            o.write(f'static const uint8_t FONT{s}_BITS[] = {{\n{c_bytes(f["bits"])}\n}};\nstatic const StudioGlyph FONT{s}_GLYPHS[] = {{\n')
            o.write('\n'.join(f'{{{g[5]},{g[0]},{g[1]},{g[2]},{g[3]},{g[4]}}},' for g in f['glyphs']) + '\n};\n')
        o.write('static const StudioFont STUDIO_FONTS[] = {\n' + '\n'.join(f'  {{{s}, {f["ascent"]}, FONT{s}_BITS, FONT{s}_GLYPHS}},' for s, f in fonts.items()) + f'\n}};\nstatic const int STUDIO_FONT_COUNT = {len(fonts)};\n')
    with open(f'{ROOT}/firmware/src/studio_icons.h', 'w') as o:
        o.write('// Made by tools/assets.py, together with runtime/icons.js: Phosphor Icons (MIT), outlines on a grid of 256 by 256.\n#pragma once\n#include <stdint.h>\n\nstruct StudioIcon { const char* name; const uint8_t* path; };\n\n')
        for i, (k, v) in enumerate(icons.items()): o.write(f'static const uint8_t ICON{i}[] = {{{",".join(str(x) for x in v)}}};\n')
        o.write('static const StudioIcon STUDIO_ICONS[] = {  // sorted by name\n' + '\n'.join(f'  {{"{k}", ICON{i}}},' for i, k in enumerate(icons)) + f'\n}};\nstatic const int STUDIO_ICON_COUNT = {len(icons)};\n')
    print('fonts', {s: len(f['bits']) for s, f in fonts.items()}, 'icons', len(icons), sum(len(v) for v in icons.values()))


main()
