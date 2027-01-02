"""Five more card styles: Neon, Blueprint, Stained glass, Pixel and Botanical."""
from random import Random
from deck_art import *

def tint(s, four, black, red, club, diamond):
    return {'S': black, 'H': red, 'C': club if four else black, 'D': diamond if four else red}[s]
def stroke(d, color, width=2, extra=''):
    return f'<path fill="none" stroke="{color}" stroke-width="{width:g}" stroke-linecap="round" stroke-linejoin="round" d="{d}" {extra}/>'
def box(x, y, w, h, color, width=2, rx=0, fill='none', extra=''):
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{rx:g}" fill="{fill}" stroke="{color}" stroke-width="{width:g}" {extra}/>'
def outline(s, x, y, size, color, width, fill='none', flip=False, extra=''):
    k = size / 100
    return suit(s, x, y, size, fill, flip, f'stroke="{color}" stroke-width="{width / k:.1f}" stroke-linejoin="round" {extra}')

# ---- Neon: glowing tubes on a dark wall.
NIGHT = '#120c2b'
def glow(draw):
    """The same shape three times: a wide haze, a halo and the bright tube."""
    return draw(13, 'opacity=".13"') + draw(7, 'opacity=".28"') + draw(2.6, '')
def neon(rank, s, four):
    ink = tint(s, four, '#4fe3ff', '#ff4f9a', '#63f5a0', '#ffb84a')
    corner = text(SANS, rank, 15, 18, 36, ink, 32) + suit(s, 31, 76, 27, ink)
    edge = box(6, 6, 238, 338, ink, 1.6, 9, extra='opacity=".75"') + box(6, 6, 238, 338, ink, 6, 9, extra='opacity=".13"')
    if rank == 'A':
        mid = glow(lambda w, e: outline(s, 125, 175, 118, ink, w, extra=e)) + glow(lambda w, e: f'<circle cx="125" cy="175" r="86" fill="none" stroke="#a96bff" stroke-width="{w}" {e}/>')
    elif rank in 'JQK':
        p = dict(ink=ink, robe='#2b1d63', trim=ink, skin='#1c1440', hair='#3a2580', line=ink)
        frame = glow(lambda w, e: box(53, 40, 144, 270, '#a96bff', w, 10, extra=e)) + '<rect x="54" y="41" width="142" height="268" rx="9" fill="#170f38"/>'
        mid = court(rank, s, p, frame)
    else:
        mid = ''.join(outline(s, x, y, 35, ink, 9, 'none', y > 175, 'opacity=".22"') + outline(s, x, y, 34, ink, 2.6, '#241a52', y > 175) for x, y in layout(rank))
    return card(mid + turned(corner), NIGHT, edge)
def neon_back():
    sun = ''.join(f'<rect x="50" y="{y}" width="150" height="{h}" fill="{c}"/>' for y, h, c in ((90, 26, '#ffd35c'), (119, 17, '#ffab57'), (139, 14, '#ff8361'), (156, 11, '#ff5c7f'), (170, 8, '#f9469b'), (181, 5, '#d944b6')))
    grid = ''.join(f'M{125 + i * 9:g} 205L{125 + i * 46:g} 350' for i in range(-9, 10)) + ''.join(f'M0 {y}H250' for y in (205, 212, 222, 236, 255, 280, 312))
    stars = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff"/>' for x, y, r in ((36, 50, 1.4), (70, 32, 1), (110, 54, 1.3), (160, 34, 1), (205, 58, 1.5), (222, 104, 1), (30, 118, 1), (186, 82, 1), (52, 84, 1)))
    inner = f'<defs><clipPath id="c"><rect x="13" y="13" width="224" height="324" rx="7"/></clipPath><clipPath id="o"><circle cx="125" cy="148" r="60"/></clipPath></defs><g clip-path="url(#c)"><rect width="250" height="350" fill="#1b1142"/>{stars}<g clip-path="url(#o)">{sun}</g><rect y="204" width="250" height="150" fill="#120a30"/>{stroke(grid, "#ff4f9a", 6, "opacity=\'.16\'")}{stroke(grid, "#ff7ab4", 1.5)}{stroke("M0 205H250", "#4fe3ff", 3)}</g>'
    return card(inner + box(13, 13, 224, 324, '#4fe3ff', 2.4, 7) + box(13, 13, 224, 324, '#4fe3ff', 9, 7, extra='opacity=".18"'), NIGHT)

# ---- Blueprint: white drafting lines on blue paper.
PAPER, CHALK = '#1c4e8c', '#eaf3ff'
def drafting(x0=10, y0=10, x1=240, y1=340):
    fine = ''.join(f'M{x} {y0}V{y1}' for x in range(x0 + 10, x1, 10)) + ''.join(f'M{x0} {y}H{x1}' for y in range(y0 + 10, y1, 10))
    return stroke(fine, '#8fb8ea', .5, 'opacity=".33"') + box(x0, y0, x1 - x0, y1 - y0, CHALK, 1.4)
def cross(x, y, k):
    return stroke(f'M{x - k:g} {y:g}H{x + k:g}M{x:g} {y - k:g}V{y + k:g}', '#a9cbf5', .9, 'stroke-dasharray="5 2 1.500 2"')
def measure(x0, x1, y):
    return stroke(f'M{x0} {y}H{x1}M{x0} {y - 4}V{y + 4}M{x1} {y - 4}V{y + 4}M{x0 + 5} {y - 3}L{x0} {y}L{x0 + 5} {y + 3}M{x1 - 5} {y - 3}L{x1} {y}L{x1 - 5} {y + 3}', '#a9cbf5', 1)
def blueprint(rank, s, four):
    ink = tint(s, four, '#ffffff', '#ffc46b', '#a5f2bd', '#8fe6ff')
    clear = f'<rect x="11" y="11" width="40" height="86" fill="{PAPER}"/>'
    corner = clear + text(SANS, rank, 15, 19, 34, ink, 31) + suit(s, 31, 75, 26, ink)
    if rank == 'A':
        mid = cross(125, 175, 84) + ''.join(f'<circle cx="125" cy="175" r="{q}" fill="none" stroke="#a9cbf5" stroke-width="1" {e}/>' for q, e in ((62, ''), (72, 'stroke-dasharray="6 4"'))) + outline(s, 125, 175, 104, ink, 2.6, PAPER) + outline(s, 125, 175, 84, ink, 1, 'none') + measure(73, 177, 268)
    elif rank in 'JQK':
        p = dict(ink=ink, robe='#2a62a6', trim='#3f7ac0', skin=PAPER, hair='#285c9d', line=ink)
        frame = f'<rect x="53" y="40" width="144" height="270" fill="{PAPER}"/>' + box(53, 40, 144, 270, CHALK, 1.4) + stroke('M125 40V310', '#a9cbf5', .8, 'stroke-dasharray="7 3 2 3"') + ''.join(f'<g transform="rotate({t} 125 175)">{stroke("M57 128A72 72 0 0 1 193 128", "#a9cbf5", .9)}</g>' for t in (0, 180))
        mid = court(rank, s, p, frame)
    else:
        mid = ''.join(cross(x, y, 23) + outline(s, x, y, 35, ink, 2, PAPER, y > 175) + outline(s, x, y, 21, ink, .9, 'none', y > 175) for x, y in layout(rank))
    return card(mid + turned(corner), PAPER, drafting())
def blueprint_back():
    # A card table seen from above, with ten places set around it.
    seats = ''.join(f'<circle cx="{125 + 88 * cos(t):.1f}" cy="{175 + 124 * sin(t):.1f}" r="12" fill="{PAPER}" stroke="{CHALK}" stroke-width="1.5"/>' + cross(125 + 88 * cos(t), 175 + 124 * sin(t), 16) for t in (i * pi / 5 + pi / 2 for i in range(10)))
    table = f'<ellipse cx="125" cy="175" rx="66" ry="100" fill="{PAPER}" stroke="{CHALK}" stroke-width="2.4"/><ellipse cx="125" cy="175" rx="58" ry="92" fill="none" stroke="#a9cbf5" stroke-width="1"/>'
    middle = cross(125, 175, 56) + ''.join(outline(q, x, y, 30, CHALK, 1.8, PAPER) for q, x, y in (('S', 125, 134), ('H', 156, 175), ('C', 125, 216), ('D', 94, 175)))
    return card(seats + table + middle, PAPER, drafting() + box(16, 16, 218, 318, CHALK, .8))

# ---- Stained glass: jewel colors held in dark lead.
LEAD = '#22202a'
def panes(seed, x0, y0, w, h, nx, ny, colors, width=2.6):
    r = Random(seed)
    at = [[(x0 + w * i / nx + (r.uniform(-.28, .28) * w / nx if 0 < i < nx else 0), y0 + h * j / ny + (r.uniform(-.28, .28) * h / ny if 0 < j < ny else 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    out = []
    for j in range(ny):
        for i in range(nx):
            a, b, c, d = at[j][i], at[j][i + 1], at[j + 1][i + 1], at[j + 1][i]
            for t in ((a, b, c), (a, c, d)) if r.random() < .5 else ((a, b, d), (b, c, d)):
                out.append(f'<path fill="{r.choice(colors)}" d="M{"L".join(f"{x:.0f} {y:.0f}" for x, y in t)}Z"/>')
    return f'<g stroke="{LEAD}" stroke-width="{width}" stroke-linejoin="round">{"".join(out)}</g>'
PALE = {'S': ['#dbe8f0', '#c9dcea', '#e9f1f3', '#d3e0ee'], 'C': ['#ddecd9', '#cde3cd', '#edf4e4', '#d6e8dc'], 'H': ['#fbe3d6', '#f8d5cb', '#fdf0df', '#f6dcd6'], 'D': ['#fdeccb', '#fbe1b3', '#fef5df', '#f7e6c8']}
JEWEL = ['#b3263a', '#d9742b', '#e9b53a', '#2f8f5b', '#1f7f8f', '#2b56a5', '#6a3d9a', '#a83279']
def glass(rank, s, four):
    ink = tint(s, four, '#1d3f86', '#bf2136', '#17733f', '#c9600f')
    corner = f'<path fill="#fffdf6" stroke="{LEAD}" stroke-width="3" stroke-linejoin="round" d="M8 8H52V98L30 110L8 98Z"/>' + text(SERIF, rank, 14, 17, 36, ink, 32) + suit(s, 30, 76, 26, ink)
    ground = f'<defs><clipPath id="g"><rect x="8" y="8" width="234" height="334" rx="6"/></clipPath></defs><g clip-path="url(#g)">{panes(rank + s, 8, 8, 234, 334, 5, 7, PALE[s])}</g>' + box(8, 8, 234, 334, LEAD, 4, 6)
    if rank == 'A':
        petals = ''.join(f'<path transform="rotate({i * 30} 125 175)" fill="{JEWEL[i % 8]}" stroke="{LEAD}" stroke-width="3" stroke-linejoin="round" d="M125 175L103 97Q125 78 147 97Z"/>' for i in range(12))
        mid = petals + f'<circle cx="125" cy="175" r="54" fill="#fff7df" stroke="{LEAD}" stroke-width="4"/>' + outline(s, 125, 175, 74, LEAD, 3, ink)
    elif rank in 'JQK':
        p = dict(ink=ink, robe={'S': '#2b56a5', 'C': '#2f8f5b', 'H': '#b3263a', 'D': '#d9742b'}[s], trim='#e9b53a', skin='#f8dcc0', hair={'S': '#6a3d9a', 'C': '#8a4b2a', 'H': '#5c2a3a', 'D': '#a83a2a'}[s], line=LEAD)
        frame = f'<defs><clipPath id="f"><rect x="53" y="40" width="144" height="270"/></clipPath></defs><g clip-path="url(#f)">{panes("c" + rank + s, 53, 40, 144, 270, 4, 6, ["#bfe0e6", "#d9eef0", "#a9d3e0", "#e8f3e8"])}</g>' + box(53, 40, 144, 270, LEAD, 4)
        mid = court(rank, s, p, frame).replace('stroke-width="1.6"', 'stroke-width="2.8"')
    else:
        mid = ''.join(outline(s, x, y, 38, LEAD, 3, ink, y > 175) for x, y in layout(rank))
    return card(mid + turned(corner), LEAD, ground)
def glass_back():
    def wheel(n, r0, r1, colors, off=0):
        return ''.join(f'<path fill="{colors[i % len(colors)]}" d="M{125 + r0 * cos(a):.1f} {175 + r0 * sin(a):.1f}L{125 + r1 * cos(a):.1f} {175 + r1 * sin(a):.1f}A{r1} {r1} 0 0 1 {125 + r1 * cos(b):.1f} {175 + r1 * sin(b):.1f}L{125 + r0 * cos(b):.1f} {175 + r0 * sin(b):.1f}Z"/>' for i in range(n) for a, b in [(off + 2 * pi * i / n, off + 2 * pi * (i + 1) / n)])
    rose = f'<g stroke="{LEAD}" stroke-width="3" stroke-linejoin="round">' + wheel(24, 74, 100, JEWEL) + wheel(12, 46, 74, ['#e9b53a', '#b3263a', '#2b56a5'], pi / 12) + wheel(12, 22, 46, ['#1f7f8f', '#f3d9a0'], 0) + '<circle cx="125" cy="175" r="22" fill="#fff3cf"/></g>' + suit('S', 125, 175, 26, LEAD)
    return card(f'<defs><clipPath id="g"><rect x="8" y="8" width="234" height="334" rx="6"/></clipPath></defs><g clip-path="url(#g)">{panes("back", 8, 8, 234, 334, 6, 8, ["#27498c", "#2f63a8", "#1f7f8f", "#6a3d9a", "#33508f"], 3)}{rose}</g>' + box(8, 8, 234, 334, LEAD, 4, 6), LEAD)

# ---- Pixel: everything sits on one square grid.
GLYPH = {
    'A': '01110 10001 10001 11111 10001 10001 10001', 'K': '10001 10010 10100 11000 10100 10010 10001', 'Q': '01110 10001 10001 10001 10101 10010 01101',
    'J': '00111 00010 00010 00010 10010 10010 01100', '1': '010 110 010 010 010 010 111', '0': '111 101 101 101 101 101 111', '2': '01110 10001 00001 00110 01000 10000 11111',
    '3': '11110 00001 00001 01110 00001 00001 11110', '4': '00010 00110 01010 10010 11111 00010 00010', '5': '11111 10000 11110 00001 00001 10001 01110',
    '6': '01110 10000 10000 11110 10001 10001 01110', '7': '11111 00001 00010 00100 00100 01000 01000', '8': '01110 10001 10001 01110 10001 10001 01110', '9': '01110 10001 10001 01111 00001 00001 01110',
}
SPRITE = {
    'H': '011000110 111101111 111111111 111111111 011111110 001111100 000111000 000010000', 'D': '000010000 000111000 001111100 011111110 111111111 011111110 001111100 000111000 000010000',
    'S': '000010000 000111000 001111100 011111110 111111111 111111111 011010110 000010000 000111000', 'C': '000111000 001111100 001111100 110111011 111111111 111111111 011010110 000010000 000111000',
}
def pixels(rows, x, y, k, colors, flip=False):
    """Rows of cells as merged horizontal runs. A cell is a key of colors, and anything else is empty."""
    paths = {}
    for j, row in enumerate(rows[::-1] if flip else rows):
        i = 0
        while i < len(row):
            n = i
            while n < len(row) and row[n] == row[i]:
                n += 1
            if row[i] in colors:
                paths.setdefault(colors[row[i]], []).append(f'M{x + i * k:g} {y + j * k:g}h{(n - i) * k:g}v{k:g}h{-(n - i) * k:g}z')
            i = n
    return ''.join(f'<path fill="{c}" shape-rendering="crispEdges" d="{"".join(d)}"/>' for c, d in paths.items())
def sprite(s, x, y, k, color, flip=False):
    rows = SPRITE[s].split()
    return pixels(rows, x - 4.5 * k, y - len(rows) * k / 2, k, {'1': color}, flip)
# Left halves, mirrored. c crown, j jewel, h hair, s skin, e eye, m mouth, b beard, r robe, t trim, o outline.
FACES = {
    'K': '........ ..o..o.o .oco.oco .occocjc .ocjcccc .occcccc .ooooooo .ohsssss .ohseoss .ohsssss .obsssmm .obbbbbb ..obbbbb .oorobbb ortrrobb orrtrrob orrrtrro',
    'Q': '........ .......o ..o...oc .oco.ocj .ojcoccc .oocccco .ohooooo ohhhhhhh ohhsssss ohhseoss ohhsssss ohhsssmm ohhhosss ohhooost ohorrtss oorrrrts orrjrrrt',
    'J': '........ ........ ...ooooo ..orrrrr .orrrrrr .orrrrrr .otttttt .ooooooo .ohhhhhh .ohsssss .ohseoss .ohsssss .ohsssmm ..oossss ..oorrss .orrtrrr orrrtrrr',
}
def pixel(rank, s, four):
    ink = tint(s, four, '#1f2340', '#d9304f', '#16834a', '#1f6fd0')
    if rank == '10':
        rows = [a + '0' + b for a, b in zip(GLYPH['1'].split(), GLYPH['0'].split())]
        corner = pixels(rows, 11, 16, 5, {'1': ink}) + pixels(rows, 12.5, 16, 5, {'1': ink})
    else:
        corner = ''.join(pixels(GLYPH[rank].split(), x, 16, 5, {'1': ink}) for x in (14.5, 17))
    corner += sprite(s, 28.500, 78, 3, ink)
    edge = pixels(['1' * 50] + ['1' + '0' * 48 + '1'] * 69 + ['1' * 50], 5, 4.6, 4.8, {'1': '#c9cfe6'})
    if rank == 'A':
        mid = sprite(s, 125, 175, 14, ink) + ''.join(pixels(['010', '111', '010'], x, y, 5, {'1': '#ffc23d'}) for x, y in ((62, 92), (173, 92), (62, 243), (173, 243)))
    elif rank in 'JQK':
        rows = [half + half[::-1] for half in FACES[rank].split()]
        robe = {'S': '#3b57c4', 'C': '#2f9e63', 'H': '#d9304f', 'D': '#e2772d'}[s]
        colors = dict(c='#ffc23d', j=robe, h={'S': '#7a4a2c', 'C': '#c98a3c', 'H': '#40304a', 'D': '#a63d2f'}[s], s='#ffd9b3', e='#fff', m='#c2455c', b={'S': '#7a4a2c', 'C': '#c98a3c', 'H': '#40304a', 'D': '#a63d2f'}[s], r=robe, t='#ffc23d', o='#1f2340')
        frame = f'<rect x="53" y="39" width="144" height="272" fill="#dfe8fb"/>' + ''.join(pixels(['1'], x, y, 8, {'1': '#c5d4f3'}) for x in range(53, 197, 8) for y in range(39, 311, 8) if (x + y) // 8 % 2 == 0)
        half = pixels(rows, 61, 39, 8, colors)
        mid = frame + half + f'<g transform="rotate(180 125 175)">{half}</g>' + box(53, 39, 144, 272, '#1f2340', 4)
    else:
        mid = ''.join(sprite(s, x, y, 4, ink, y > 175) for x, y in layout(rank))
    return card(mid + turned(corner), '#fbfcff', edge)
def pixel_back():
    cells = []
    for j in range(42):
        cells.append(''.join('b' if (i + j) % 8 == 0 or (i - j) % 8 == 0 else 'c' if (i % 8, j % 8) in ((4, 0), (0, 4)) else 'a' for i in range(29)))
    body = pixels(cells, 9, 7, 8, {'a': '#3a3f9e', 'b': '#6f7be0', 'c': '#ffc23d'})
    badge = '<rect x="73" y="123" width="104" height="104" fill="#1f2340"/><rect x="81" y="131" width="88" height="88" fill="#fbfcff"/>' + sprite('S', 125, 175, 8, '#1f2340')
    return card(body + badge, '#fbfcff')

# ---- Botanical: pressed leaves and blossom on cream paper.
LEAF, SAGE, STEM = '#4f7a4b', '#86a878', '#6b7d4d'
def leaf(x, y, size, turn, color=LEAF):
    return f'<path transform="translate({x:.1f} {y:.1f}) rotate({turn:.0f}) scale({size / 20:.2f})" fill="{color}" d="M0 0C6-3 9-11 0-20C-9-11-6-3 0 0Z"/>'
def bloom(x, y, size, color, heart='#f0c04d'):
    return ''.join(f'<ellipse transform="translate({x:.1f} {y:.1f}) rotate({t})" cy="{-size * .55:.1f}" rx="{size * .33:.1f}" ry="{size * .5:.1f}" fill="{color}"/>' for t in range(0, 360, 72)) + f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{size * .25:.1f}" fill="{heart}"/>'
def wreath(cx, cy, rx, ry, n, petals):
    out = f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="none" stroke="{STEM}" stroke-width="1.8"/>'
    for i in range(n):
        t = 2 * pi * i / n
        x, y, turn = cx + rx * cos(t), cy + ry * sin(t), t * 180 / pi + 180
        out += leaf(x, y, 21, turn - 50, SAGE if i % 2 else LEAF) + leaf(x, y, 17, turn + 48, LEAF if i % 2 else SAGE)
    return out + ''.join(bloom(cx + rx * cos(t), cy + ry * sin(t), 13, petals[i % len(petals)]) for i, t in enumerate(pi / 4 + i * pi / 2 for i in range(4)))
def spray(petal):
    """A sprig for the top right corner."""
    points = [(236, 116), (233, 92), (224, 66), (208, 46), (186, 32), (160, 24), (134, 18)]
    out = stroke('M236 118C236 66 196 24 130 17', STEM, 1.8)
    for i, (x, y) in enumerate(points):
        out += leaf(x, y, 17, -10 - i * 14 - 48, SAGE if i % 2 else LEAF) + leaf(x, y, 14, -10 - i * 14 + 42, LEAF if i % 2 else SAGE)
    return out + bloom(217, 55, 13, petal) + bloom(174, 27, 9, petal)
def botanical(rank, s, four):
    ink = tint(s, four, '#25392c', '#b5402f', '#3f7d2c', '#2f6499')
    petal = {'S': '#8f86bd', 'C': '#e2b64a', 'H': '#d97b78', 'D': '#e39a5b'}[s]
    corner = text(SERIF, rank, 14, 17, 36, ink, 32) + suit(s, 30, 75, 26, ink)
    edge = box(.6, .6, 248.8, 348.8, '#d9cfb2', 1.2, 12)
    if rank == 'A':
        mid = wreath(125, 175, 70, 84, 16, [petal]) + suit(s, 125, 175, 78, ink)
        return card(mid + turned(corner), '#fbf6e6', edge)
    if rank in 'JQK':
        p = dict(ink=ink, robe={'S': '#56619a', 'C': '#5c8a4d', 'H': '#b5503f', 'D': '#c9803e'}[s], trim='#eac46a', skin='#f7dcc0', hair={'S': '#4a3b32', 'C': '#8b5a34', 'H': '#c58a45', 'D': '#5b3a2d'}[s], line='#33402f')
        sprigs = ''.join(leaf(62, y, 17, turn, c) for y, turn, c in ((150, 25, LEAF), (150, -10, SAGE), (128, 30, SAGE), (128, -8, LEAF), (106, 24, LEAF))) + stroke('M61 172Q58 130 64 90', STEM, 1.6) + bloom(65, 86, 11, petal) + ''.join(leaf(188, y, 17, turn, c) for y, turn, c in ((150, -25, LEAF), (150, 10, SAGE), (130, -28, SAGE))) + stroke('M189 172Q192 146 187 126', STEM, 1.6) + bloom(187, 122, 10, petal)
        frame = '<rect x="53" y="40" width="144" height="270" rx="8" fill="#f1ead0" stroke="#86a878" stroke-width="2.4"/>' + turned(sprigs)
        return card(court(rank, s, p, frame) + turned(corner), '#fbf6e6', edge)
    return card(turned(spray(petal)) + pips(rank, s, ink) + turned(corner), '#fbf6e6', edge)
def botanical_back():
    r, body = Random('garden'), []
    for j in range(9):
        for i in range(7):
            x, y = 8 + i * 40 + (20 if j % 2 else 0), 12 + j * 41
            t = r.uniform(0, 360)
            body.append(''.join(leaf(x, y, 25, t + k * 60, ('#5f9068', '#8fb58a')[k % 2]) for k in range(6)) + bloom(x, y, 13, ('#e39a8b', '#f0d9a0', '#f7efe0', '#c7a6d0')[(i + j * 2) % 4], '#d99a2b'))
    return card(f'<defs><clipPath id="c"><rect x="12" y="12" width="226" height="326" rx="7"/></clipPath></defs><g clip-path="url(#c)"><rect width="250" height="350" fill="#24493a"/>{"".join(body)}</g>' + box(18, 18, 214, 314, '#f7efe0', 1.6, 4), '#fbf6e6')
