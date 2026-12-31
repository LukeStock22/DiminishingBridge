"""Shared drawing pieces for scripts/make-decks.py."""
from math import cos, pi, sin
from pathlib import Path
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

W, H = 250, 350
out = Path('public/cards')
def font(path, weight):
    return instantiateVariableFont(TTFont(f'node_modules/@fontsource-variable/{path}'), {'wght': weight})
SERIF = font('source-serif-4/files/source-serif-4-latin-wght-normal.woff2', 700)
SANS = font('manrope/files/manrope-latin-wght-normal.woff2', 800)

SUITS = {
    'H': 'M0 46C-18 26-50 6-50-19C-50-37-37-47-24-47C-12-47-4-40 0-30C4-40 12-47 24-47C37-47 50-37 50-19C50 6 18 26 0 46Z',
    'D': 'M0-50C10-30 24-12 40 0C24 12 10 30 0 50C-10 30-24 12-40 0C-24-12-10-30 0-50Z',
    'S': 'M0-50C16-26 48-10 48 16C48 32 36 40 25 40C16 40 9 36 5 29C6 38 10 45 18 50H-18C-10 45-6 38-5 29C-9 36-16 40-25 40C-36 40-48 32-48 16C-48-10-16-26 0-50Z',
    'C': 'M0-50A23 23 0 0 1 20-15A23 23 0 1 1 5 22C6 36 10 44 18 50H-18C-10 44-6 36-5 22A23 23 0 1 1-20-15A23 23 0 0 1 0-50Z',
}
def suit(s, x, y, size, fill, flip=False, extra=''):
    return f'<path transform="translate({x:g} {y:g}) scale({size / 100 * (-1 if flip else 1):g})" fill="{fill}" d="{SUITS[s]}" {extra}/>'

def text(f, word, x, y, height, fill, limit=1e9, center=False):
    """The word as an outline, because an image cannot use the page's fonts. (x, y) is its top left."""
    glyphs, cmap = f.getGlyphSet(), f.getBestCmap()
    def draw(pen, a, b, c, d, e, g):
        at = 0
        for ch in word:
            glyph = glyphs[cmap[ord(ch)]]
            glyph.draw(TransformPen(pen, (a, b, c, d, e + at * a, g)))
            at += glyph.width * (0.9 if len(word) > 1 else 1)
    box = BoundsPen(glyphs)
    draw(box, 1, 0, 0, 1, 0, 0)
    x0, y0, x1, y1 = box.bounds
    cap = f['OS/2'].sCapHeight
    k = height / cap
    kx = min(k, limit / (x1 - x0))
    pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    left = x - (x1 - x0) * kx / 2 if center else x
    draw(pen, kx, 0, 0, -k, left - x0 * kx, y + cap * k)
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'

COLUMNS = {'l': 85, 'c': 125, 'r': 165}
def layout(rank):
    n = int(rank)
    a, b, m = 74, 276, 175
    third = (b - a) / 3
    sides = {2: [], 3: [], 4: [a, b], 5: [a, b], 6: [a, m, b], 7: [a, m, b], 8: [a, m, b], 9: [a, a + third, b - third, b], 10: [a, a + third, b - third, b]}[n]
    middle = {2: [a, b], 3: [a, m, b], 4: [], 5: [m], 6: [], 7: [(a + m) / 2], 8: [(a + m) / 2, (m + b) / 2], 9: [m], 10: [a + third / 2, b - third / 2]}[n]
    return [(COLUMNS[c], y) for y in sides for c in 'lr'] + [(125, y) for y in middle]
def pips(rank, s, fill, size=36):
    return ''.join(suit(s, x, y, size, fill, y > 175) for x, y in layout(rank))

def person(rank, s, p):
    """Half of a court card. Everything is original and made of simple shapes."""
    ink, robe, trim, skin, hair, line = p['ink'], p['robe'], p['trim'], p['skin'], p['hair'], p['line']
    st = f'stroke="{line}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"'
    a = []
    if rank == 'Q':
        a.append(f'<path fill="{hair}" {st} d="M96 104C92 74 158 74 154 104C156 122 168 134 163 156H87C82 134 94 122 96 104Z"/>')
    if rank == 'J':
        a.append(f'<path fill="{hair}" {st} d="M99 98H151C155 112 158 126 154 135H96C92 126 95 112 99 98Z"/>')
    # Robe, collar and trim.
    a.append(f'<path fill="{robe}" {st} d="M59 175C60 154 78 146 108 139H142C172 146 190 154 191 175Z"/>')
    a.append(f'<path fill="{trim}" {st} d="M78 150L92 144L112 175H96ZM172 150L158 144L138 175H154Z"/>')
    for i in range(3):
        a.append(f'<circle cx="{68 + i * 6}" cy="{168 - i * 4}" r="1.6" fill="{trim}"/><circle cx="{182 - i * 6}" cy="{168 - i * 4}" r="1.6" fill="{trim}"/>')
    a.append(f'<path fill="{skin}" {st} d="M115 126H135V141L125 154L115 141Z"/>')
    a.append(f'<path fill="{skin}" {st} d="M105 96H145V114C145 128 135 137 125 137C115 137 105 128 105 114Z"/>')
    if rank == 'K':
        a.append(f'<path fill="{hair}" {st} d="M105 108C109 118 116 120 125 117C134 120 141 118 145 108C149 128 140 150 125 160C110 150 101 128 105 108Z"/>')
        a.append(f'<path fill="none" {st} d="M119 124Q125 128 131 124"/>')
    else:
        lips = trim if rank == 'J' else robe
        a.append(f'<path fill="none" stroke="{lips}" stroke-width="2.6" stroke-linecap="round" d="M120 127Q125 130 130 127"/>')
    a.append(f'<path fill="none" {st} d="M111 104Q115 101 119 104M131 104Q135 101 139 104M125 106V115L122 117"/>')
    a.append(f'<circle cx="115.5" cy="108.5" r="1.9" fill="{line}"/><circle cx="134.500" cy="108.5" r="1.9" fill="{line}"/>')
    if rank == 'Q':
        a.append(f'<path fill="{hair}" {st} d="M104 106C104 92 116 92 125 90C134 92 146 92 146 106C140 98 132 97 125 97C118 97 110 98 104 106Z"/>')
        a.append(f'<path fill="{trim}" {st} d="M101 90Q125 80 149 90L153 68L139 77L125 58L111 77L97 68Z"/>')
        a.append(''.join(f'<circle cx="{x}" cy="{y}" r="3.2" fill="{robe}" {st}/>' for x, y in ((97, 66), (125, 56), (153, 66))))
    if rank == 'K':
        a.append(f'<path fill="{trim}" {st} d="M101 97H149L155 64L140 78L125 56L110 78L95 64Z"/><path fill="{robe}" {st} d="M101 97H149L150 89H100Z"/>')
        a.append(f'<circle cx="125" cy="76" r="4" fill="{robe}" {st}/>')
    if rank == 'J':
        a.append(f'<path fill="{trim}" {st} d="M147 80C164 78 176 66 176 50C160 52 146 62 143 76Z"/><path fill="none" {st} d="M147 79C156 72 166 62 173 54"/>')
        a.append(f'<path fill="{robe}" {st} d="M97 88C94 68 124 62 148 72C160 78 158 88 153 90Z"/><path fill="{trim}" {st} d="M99 88H153V97H99Z"/>')
    return ''.join(a)

def court(rank, s, p, frame):
    half = person(rank, s, p)
    symbol = suit(s, 172, 72 if rank != 'J' else 108, 26, p['ink'])
    return (f'<defs><clipPath id="t"><path d="M53 40H197V175H53Z"/></clipPath><g id="h" clip-path="url(#t)">{half}{symbol}</g></defs>{frame}'
            f'<use href="#h"/><use href="#h" transform="rotate(180 125 175)"/><path stroke="{p["trim"]}" stroke-width="3" d="M54 175H196"/>')

def turned(body):
    return body + f'<g transform="rotate(180 125 175)">{body}</g>'
def card(body, face, edge=''):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><rect width="{W}" height="{H}" rx="12.5" fill="{face}"/>{edge}{body}</svg>\n')
def ring(cx, cy, r0, r1, n, color, width, a0=0, a1=2 * pi):
    d = ''.join(f'M{cx + r0 * cos(t):.1f} {cy + r0 * sin(t):.1f}L{cx + r1 * cos(t):.1f} {cy + r1 * sin(t):.1f}' for t in (a0 + (a1 - a0) * i / n for i in range(n + (a1 - a0 < 6))))
    return f'<path stroke="{color}" stroke-width="{width}" stroke-linecap="round" d="{d}"/>'
