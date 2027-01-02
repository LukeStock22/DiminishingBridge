"""Two golf decks: 52 courses as small travel posters, and the layouts of 52 famous holes.
All of it is original artwork. The outlines of the holes come from Overture Maps (© OpenStreetMap contributors)."""
from random import Random
from deck_art import *

CREAM, PINE = '#fbf8ee', '#1d4a36'
SUIT_INK = {'S': '#15241d', 'C': '#15241d', 'H': '#c4262f', 'D': '#c4262f'}
FOUR = {'C': '#12803e', 'D': '#1a63bf'}
PW, PH = 186, 254  # the picture, whose top left is (54, 10)

def poly(points, fill, extra=''):
    return f'<path fill="{fill}" d="M{"L".join(f"{x:.0f} {y:.0f}" for x, y in points)}Z" {extra}/>'
def curve(points, close=True):
    """A smooth line through every point."""
    n, d = len(points), f'M{points[0][0]:.0f} {points[0][1]:.0f}'
    at = (lambda i: points[i % n]) if close else (lambda i: points[max(0, min(n - 1, i))])
    for i in range(n if close else n - 1):
        a, b, c, e = at(i - 1), at(i), at(i + 1), at(i + 2)
        d += f'C{b[0] + (c[0] - a[0]) / 6:.0f} {b[1] + (c[1] - a[1]) / 6:.0f} {c[0] - (e[0] - b[0]) / 6:.0f} {c[1] - (e[1] - b[1]) / 6:.0f} {c[0]:.0f} {c[1]:.0f}'
    return d + ('Z' if close else '')
def blob(points, fill, extra=''):
    return f'<path fill="{fill}" d="{curve(points)}" {extra}/>'
def ellipse(x, y, rx, ry, fill, extra=''):
    return f'<ellipse cx="{x:g}" cy="{y:g}" rx="{rx:g}" ry="{ry:g}" fill="{fill}" {extra}/>'
def rect(x, y, w, h, fill, extra=''):
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" fill="{fill}" {extra}/>'
def line(d, color, width=1.5, extra=''):
    return f'<path fill="none" stroke="{color}" stroke-width="{width:g}" stroke-linecap="round" stroke-linejoin="round" d="{d}" {extra}/>'

def flag(x, y, h=30, color='#d8323c'):
    return ellipse(x, y, 3, 1.2, '#173524') + line(f'M{x} {y}V{y - h}', '#fff', 1.6) + f'<path fill="{color}" d="M{x} {y - h}L{x + h * .5:g} {y - h * .82:g}L{x} {y - h * .64:g}Z"/>'

def frame(rank, s, four, picture, title, sub):
    ink = FOUR[s] if four else SUIT_INK[s]
    corner = text(SERIF, rank, 12, 17, 38, ink, 33) + suit(s, 28, 81, 29, ink)
    lines = title.split('|')
    words = ''.join(text(SANS, w.upper(), 147, 276 + i * 18 + (9 if len(lines) == 1 else 0), 12, PINE, 178, True) for i, w in enumerate(lines))
    words += text(SANS, sub, 147, 317, 9.5, '#5d6d61', 178, True)
    small = suit(s, 28, 306, 20, ink)
    return card(f'<defs><clipPath id="p"><rect width="{PW}" height="{PH}" rx="7"/></clipPath></defs>{corner}{small}<g transform="translate(54 10)" clip-path="url(#p)">{picture}</g>{words}', CREAM, f'<rect x=".6" y=".6" width="248.8" height="348.8" rx="12" fill="none" stroke="#d8d2bd" stroke-width="1.2"/>')

# ---- Courses. Each poster is a sky, something far away, a landmark and a green.
SKY = {
    'day': ('#8fc7dc', '#b7dde6', '#dff0ec', '#fff6d8'), 'gold': ('#f0a75c', '#f6c37c', '#fbe0a8', '#fff5d2'),
    'dusk': ('#4b5b8f', '#a3718f', '#ec9c7c', '#ffe2ae'), 'grey': ('#8ea3ad', '#aebfc4', '#d2dbd8', '#eef1ea'),
    'pink': ('#e58f8a', '#f0b09c', '#f9d5b4', '#fff1d6'), 'teal': ('#4aa3a8', '#86c5bd', '#c9e4cf', '#fff3c9'),
}
GRASS = {
    'park': ('#2f7a48', '#4c9c57', '#8bc96a'), 'links': ('#a39a4e', '#7fa152', '#b5cf72'), 'heath': ('#7d5a75', '#5f8d4e', '#a2ca68'),
    'pine': ('#3b6b43', '#589a53', '#98cc6c'), 'sand': ('#c8a867', '#78a453', '#b4d275'), 'tropic': ('#1f8055', '#43a860', '#97d670'),
}
def hills(r, base, high, color, n=6):
    points = [(-12 + i * 210 / n, base - r.uniform(.25, 1) * high) for i in range(n + 1)]
    return f'<path fill="{color}" d="{curve(points, False)}L198 254H-12Z"/>'
def peaks(r, base, high, color, snow=None, n=4):
    out, step = [], 210 / n
    for i in range(n):
        x, h, w = step * (i + .5) - 12 + r.uniform(-8, 8), high * r.uniform(.65, 1), step * r.uniform(.8, 1.1)
        out.append(poly([(x - w, base), (x, base - h), (x + w, base)], color))
        out.append(poly([(x, base - h), (x + w, base), (x + w * .15, base)], '#000', 'opacity=".13"'))
        if snow:
            k = .36
            out.append(poly([(x - w * k, base - h * (1 - k)), (x, base - h), (x + w * k, base - h * (1 - k)), (x + w * .14, base - h * .74), (x, base - h * .58), (x - w * .14, base - h * .74)], snow))
    return ''.join(out)
def sea(y=112, color='#2f7f9e', to=254):
    marks = ''.join(f'M{x} {yy}h{w}' for x, yy, w in ((14, y + 8, 22), (70, y + 14, 30), (128, y + 7, 26), (40, y + 21, 18), (150, y + 20, 22)))
    return rect(0, y, PW, to - y, color) + line(marks, '#fff', 1.4, 'opacity=".5"')
def pine(x, y, h, c='#1f4d38'):
    return rect(x - 1.5, y - h * .2, 3, h * .2, '#5d4030') + ''.join(poly([(x - h * w, y - h * a), (x, y - h * b), (x + h * w, y - h * a)], c) for w, a, b in ((.24, .14, .55), (.19, .38, .77), (.13, .6, 1)))
def tall(x, y, h, c='#2a5b3f'):
    return line(f'M{x} {y}L{x + h * .04:.0f} {y - h * .8:.0f}', '#7a5238', 3) + ''.join(ellipse(x + h * a, y - h * b, h * w, h * .09, c) for a, b, w in ((-.08, .66, .17), (.13, .76, .17), (.02, .9, .2)))
def oak(x, y, h, c='#2c6a42'):
    return line(f'M{x} {y}V{y - h * .5:.0f}', '#5d4030', 3.5) + ''.join(ellipse(x + h * a, y - h * b, h * q, h * q, c) for a, b, q in ((-.2, .5, .2), (.2, .5, .2), (0, .7, .27)))
def cypress(x, y, h, c='#234d3a'):
    return line(f'M{x} {y}C{x + 2} {y - h * .3:.0f} {x - 8} {y - h * .4:.0f} {x + 4} {y - h * .75:.0f}M{x - 1} {y - h * .4:.0f}L{x + h * .32:.0f} {y - h * .66:.0f}', '#5b4334', 4) + ''.join(ellipse(x + h * a, y - h * b, h * w, h * .1, c) for a, b, w in ((-.14, .76, .24), (.12, .88, .3), (.36, .7, .24)))
def palm(x, y, h):
    top = (x + h * .16, y - h)
    leaves = ''.join(f'M{top[0]:.0f} {top[1]:.0f}q{a * h:.0f} {b * h:.0f} {c * h:.0f} {d * h:.0f}' for a, b, c, d in ((.16, -.16, .34, .06), (-.16, -.16, -.34, .06), (.14, -.02, .24, .22), (-.14, -.02, -.24, .22), (.02, -.18, .12, -.22)))
    return line(f'M{x} {y}Q{x} {y - h * .5:.0f} {top[0]:.0f} {top[1]:.0f}', '#7d5a3c', 3) + line(leaves, '#1f6e46', 4)
def gum(x, y, h):
    return line(f'M{x} {y}Q{x + 4} {y - h * .4:.0f} {x - 3} {y - h * .7:.0f}M{x + 2} {y - h * .35:.0f}L{x + h * .22:.0f} {y - h * .7:.0f}', '#e6dcc8', 3.5) + ''.join(ellipse(x + h * a, y - h * b, h * w, h * .12, '#5f7f5a') for a, b, w in ((-.13, .78, .2), (.22, .77, .18), (.04, .94, .2)))
def shrubs(r, y0, y1, colors, size=6):
    """Flowering shrubs in the two front corners, so the fairway between them stays clear."""
    out, leaf = '', '#4a3350' if colors is HEATHER else '#3f5a2c'
    spots = [(x if left else PW - x, y) for left in (True, False) for x, y in ((3, y1 - 24), (26, y1 - 14), (4, y1 - 5), (44, y1 - 1), (22, y1 + 3))]
    for x, y in sorted(spots, key=lambda p: p[1]):
        w = size * r.uniform(2.1, 2.6)
        out += ellipse(round(x, 1), round(y, 1), round(w, 1), round(w * .62, 1), leaf)
        for i in range(13):
            a, q = i * 2.4, (i / 13) ** .5 * .78
            out += ellipse(round(x + w * q * cos(a), 1), round(y - w * .08 + w * .56 * q * sin(a), 1), round(w * .17, 1), round(w * .12, 1), colors[i % len(colors)])
    return out
def bushes(r, y0, y1, colors, n=26, size=6, x0=0, x1=PW):
    if y0 > 200 and (x0, x1) == (0, PW): return shrubs(r, y0, y1, colors, size)
    return ''.join(ellipse(round(r.uniform(x0, x1)), round(r.uniform(y0, y1)), round(size * r.uniform(.7, 1.3), 1), round(size * r.uniform(.45, .8), 1), r.choice(colors)) for _ in range(n))
def lighthouse(x, y, h, stripe=None):
    w = h * .12
    if stripe == 'kinsale':  # The Old Head of Kinsale: black with two white bands.
        edge = lambda t: w * (1 - .4 * t / .78)
        band = lambda a, b, c: poly([(x - edge(a), y - h * a), (x - edge(b), y - h * b), (x + edge(b), y - h * b), (x + edge(a), y - h * a)], c)
        return band(0, .78, '#27343a') + band(.2, .34, '#fdfaf0') + band(.5, .64, '#fdfaf0') + rect(x - w * .85, y - h * .81, w * 1.7, h * .04, '#27343a') + rect(x - w * .5, y - h * .92, w, h * .12, '#ffd97a') + poly([(x - w * .7, y - h * .91), (x, y - h), (x + w * .7, y - h * .91)], '#27343a')
    out = poly([(x - w, y), (x - w * .6, y - h * .78), (x + w * .6, y - h * .78), (x + w, y)], '#fdfaf0')
    if stripe:
        out += poly([(x - w * .87, y - h * .26), (x - w * .75, y - h * .5), (x + w * .75, y - h * .5), (x + w * .87, y - h * .26)], stripe)
    return out + rect(x - w * .85, y - h * .81, w * 1.7, h * .04, '#27343a') + rect(x - w * .5, y - h * .92, w, h * .12, '#ffd97a') + poly([(x - w * .7, y - h * .91), (x, y - h), (x + w * .7, y - h * .91)], '#27343a')
def house(x, y, w, h, wall='#f5efdf', roof='#5b4a44', wings=True):
    out = rect(x - w / 2, y - h * .55, w, h * .55, wall) + poly([(x - w * .54, y - h * .55), (x - w * .4, y - h * .86), (x + w * .4, y - h * .86), (x + w * .54, y - h * .55)], roof)
    if wings:
        out += rect(x - w * .1, y - h * .8, w * .2, h * .8, wall) + poly([(x - w * .14, y - h * .78), (x, y - h * 1.05), (x + w * .14, y - h * .78)], roof)
    return out + ''.join(rect(x - w * .44 + i * w * .125, y - h * .36, w * .055, h * .18, '#47606b') for i in range(8) if not (wings and i in (3, 4))) + rect(x - w * .03, y - h * .26, w * .06, h * .26, '#47606b')
def castle(x, y, w, h, c='#8b8177', windows=True):
    out = rect(x - w / 2, y - h * .55, w, h * .55, c)
    for k, t in ((-.5, .85), (-.14, 1), (.3, .75)):
        out += rect(x + w * k, y - h * t, w * .2, h * t, c) + ''.join(rect(x + w * (k + j * .08), y - h * t - 3, w * .045, 3.5, c) for j in range(3))
    return out + (''.join(rect(x + w * k, y - h * .5, 3, 7, '#3b3a3d') for k in (-.42, -.06, .12, .38)) if windows else '')
def ruin(x, y, w, h, c='#6e6660'):
    return poly([(x - w / 2, y), (x - w / 2, y - h * .8), (x - w * .4, y - h), (x - w * .33, y - h * .55), (x - w * .16, y - h * .6), (x - w * .12, y - h * .9), (x + w * .02, y - h * .95), (x + w * .06, y - h * .4), (x + w * .24, y - h * .5), (x + w * .28, y - h * .75), (x + w * .4, y - h * .7), (x + w / 2, y)], c) + rect(x - w * .44, y - h * .5, 4, 8, '#f4e5c4') + rect(x - w * .06, y - h * .6, 4, 8, '#f4e5c4')
def windmill(x, y, h):
    cy = y - h * .72
    return poly([(x - h * .17, y), (x - h * .1, cy), (x + h * .1, cy), (x + h * .17, y)], '#8d7a63') + poly([(x - h * .13, cy), (x, cy - h * .14), (x + h * .13, cy)], '#54453c') + line(''.join(f'M{x} {cy:.0f}L{x + h * .42 * cos(a):.0f} {cy + h * .42 * sin(a):.0f}' for a in (.5, 2.07, 3.64, 5.21)), '#fff7e6', 4) + ellipse(x, cy, 3, 3, '#54453c')
def ridge(points, color, base=254):
    """A rounded mountain line from left to right."""
    return f'<path fill="{color}" d="{curve(points, False)}L{points[-1][0]} {base}H{points[0][0]}Z"/>'
def chateau(x, y):
    """The Banff Springs Hotel: pale stone blocks under steep dark roofs, a tall tower in the middle."""
    wall, shade, roof, dark = '#c9b08c', '#b39a78', '#55635f', '#434f4c'
    def block(a, w, h, rise, c=wall):
        rows = ''.join(rect(a + 3 + i * 5, y - h + 4 + j * 7, 2, 3.5, '#5a5148') for i in range(int((w - 3) // 5)) for j in range(int((h - 3) // 7)))
        return rect(a, y - h, w, h, c) + poly([(a - 1.5, y - h), (a + 5, y - h - rise), (a + w - 5, y - h - rise), (a + w + 1.5, y - h)], roof) + rows
    def gable(a, w, h, rise, c=wall):
        rows = ''.join(rect(a + 3 + i * 5, y - h + 3 + j * 7, 2, 3.5, '#5a5148') for i in range(int((w - 3) // 5)) for j in range(int((h - 3) // 7)))
        return rect(a, y - h, w, h, c) + poly([(a - 1.5, y - h), (a + w / 2, y - h - rise), (a + w + 1.5, y - h)], dark) + rows
    out = block(x - 50, 34, 24, 12, shade) + block(x + 16, 34, 24, 12, shade) + gable(x - 52, 13, 30, 15) + gable(x + 39, 13, 30, 15)
    out += block(x - 24, 48, 38, 15) + gable(x - 25, 13, 44, 17) + gable(x + 12, 13, 44, 17)
    return out + block(x - 9, 18, 58, 17, '#d5bd9a') + line(f'M{x - 3} {y - 75}v-5M{x + 4} {y - 75}v-4', dark, 1.5)
def azaleas(r, spots, size=9):
    """Azalea bushes: dark leaves below, a rounded head of flowers, lighter on top."""
    out = ''
    for x, y, c, light in spots:
        q = size * r.uniform(.85, 1.15)
        out += ellipse(x, round(y, 1), round(q * 1.15, 1), round(q * .72, 1), '#1f5b3a')
        out += ellipse(x, round(y - q * .22, 1), round(q, 1), round(q * .6, 1), c) + ellipse(round(x - q * .2, 1), round(y - q * .4, 1), round(q * .6, 1), round(q * .3, 1), light)
    return out
def bunker(x, y, w, h):
    return ellipse(x, y, w, h, '#8a7646') + ellipse(x, y + h * .18, w * .94, h * .8, '#f3e2b3')
def bluff(rim, foot, c='#8d7b69'):
    """A rock face from a rim of grass down to a foot in the sea, with seams and surf along the foot."""
    out = poly(rim + foot[::-1], c)
    for (a, b), (d, e) in zip(rim, foot):
        out += line(f'M{a} {b + 5}L{a * .7 + d * .3:.0f} {b * .7 + e * .3:.0f}l3 {(e - b) * .2:.0f}', '#5b4c42', 1.8, 'opacity=".45"')
    return out + line('M' + 'L'.join(f'{d} {e}' for d, e in foot), '#fff', 2.6, 'opacity=".85"')
def cliff(side, top, c='#8d7b69', grass='#6d9a50', reach=80, base=156, cap=9):
    x = (lambda v: round(v if side == 'l' else PW - v))
    rim = [(x(-4), top + cap), (x(reach * .28), top + cap + 1), (x(reach * .55), top + cap - 1), (x(reach * .8), top + cap + 2), (x(reach), top + cap * .6)]
    foot = [(x(-4), base), (x(reach * .3), base - 2), (x(reach * .62), base + 2), (x(reach * .9), base - 1), (x(reach + 9), base - 4)]
    return bluff(rim, foot, c) + f'<path fill="{grass}" d="M{x(-4)} {top - 3}Q{x(reach * .5)} {top - 4} {x(reach * .82)} {top}Q{x(reach)} {top + 2} {x(reach)} {top + cap * .6:g}' + ''.join(f'L{a} {b}' for a, b in rim[::-1]) + 'Z"/>'
def turf(c, y=128):
    """Level ground behind the hole for a building to stand on."""
    return f'<path fill="{c}" d="M-4 {y + 1}Q50 {y - 3} 96 {y}T190 {y - 1}V170H-4Z"/>'
def footbridge(x, y, w, rise, c, deck):
    """A stone bridge seen from the side: both ends on grass, the stream passing under the arch."""
    l, q = x - w / 2, w * .2
    out = f'<path fill="{c}" d="M{l:g} {y}Q{x} {y - rise * 2:g} {x + w / 2:g} {y}V{y + 11}H{x + q:g}Q{x} {y - rise * .9:g} {x - q:g} {y + 11}H{l:g}Z"/>'
    return out + line(f'M{l:g} {y}Q{x} {y - rise * 2:g} {x + w / 2:g} {y}', deck, 3) + line(f'M{x - q:g} {y + 10}Q{x} {y - rise * .9:g} {x + q:g} {y + 10}', '#5b4c42', 1.3, 'opacity=".5"') + line(''.join(f'M{l + w * t:g} {y + 4}h{w * .07:g}' for t in (.05, .17, .78, .9)), '#5b4c42', 1.1, 'opacity=".45"')
def birds(x, y):
    return line(f'M{x} {y}q4 -5 7 0q4 -5 7 0M{x + 17} {y + 8}q3 -4 6 0q3 -4 6 0', '#3a4a50', 1.4)

def ground(r, kind, y=140, gx=112, gy=164, shape='wind'):
    rough, fair, green = GRASS[kind]
    out = f'<path fill="{rough}" d="M-4 {y + 6}Q50 {y - 8} 96 {y}T190 {y - 2}V254H-4Z"/>'
    if shape == 'wind':
        out += f'<path fill="{fair}" d="M{gx - 26} {gy}C{gx + 8} {gy + 18} {gx - 78} {gy + 34} 14 254H150C{gx - 6} {gy + 44} {gx + 58} {gy + 24} {gx + 30} {gy}Z"/>'
    return out + ellipse(gx, gy, 38, 11, green) + ellipse(gx, gy - 1, 34, 9, '#fff', 'opacity=".12"')

def course(name, spec):
    sky, kind, parts = spec
    r = Random(name)
    a, b, c, sun = SKY[sky]
    out = rect(0, 0, PW, 150, a) + rect(0, 40, PW, 110, b) + rect(0, 78, PW, 80, c)
    sx = r.choice([42, 146])
    if name.endswith('County Down'): sx = 40  # Slieve Donard fills the right of the sky
    out += ellipse(sx, 38, 15, 15, sun)
    return out + parts(r, kind)

def G(r, k, **o):
    """Ground, two bunkers and the flag, in front of whatever a course puts behind them."""
    sand = o.pop('sand', True)
    gx, gy = o.get('gx', 112), o.get('gy', 164)
    return ground(r, k, **o) + (bunker(gx - 50, gy + 10, 15, 6) + bunker(gx + 44, gy + 16, 17, 7) if sand else '') + flag(gx + 6, gy)
def trees(r, kind, y, n, h, x0=-6, x1=192, **o):
    return ''.join(kind(round(x0 + (x1 - x0) * (i + r.uniform(.2, .8)) / n), y + round(r.uniform(-3, 4)), round(h * r.uniform(.75, 1.15)), **o) for i in range(n))
GORSE, HEATHER, AZALEA = ['#e4b92f', '#f0cc4a', '#6b7a34'], ['#93628c', '#a877a0', '#74506f'], ['#e2608f', '#f08bb0', '#c93f74', '#fff']

COURSES = {
    # Spades: Scotland and Ireland.
    'AS': ('St Andrews|Old Course', 'Scotland', ('gold', 'links', lambda r, k: turf('#a39a4e', 126) + ''.join(rect(x, 132 - h, 15, h, c) + poly([(x - 1, 132 - h), (x + 7.5, 125 - h), (x + 16, 132 - h)], '#5f5750') + rect(x + 3, 136 - h, 3, 5, '#4a4f55') + rect(x + 9, 136 - h, 3, 5, '#4a4f55') for x, h, c in ((126, 22, '#9c8f80'), (141, 18, '#b0a290'), (156, 24, '#8d8175'), (171, 19, '#a19485')))
        + rect(84, 90, 40, 42, '#a85c45') + poly([(82, 90), (88, 80), (120, 80), (126, 90)], '#5d4a46') + rect(83, 80, 15, 52, '#b56a50') + rect(82, 79, 17, 3, '#f0dcc0') + '<path fill="#7f9a8f" d="M83.5 79C83.5 69 88 65 90.5 65S97.5 69 97.5 79Z"/>' + line('M90.5 66V60', '#7f9a8f', 1.5) + ''.join(rect(88.5 + i * 9, 95 + j * 12, 4, 7, '#f0dcc0') for i in range(4) for j in range(3))
        + rect(22, 104, 58, 28, '#c9b591') + rect(18, 112, 12, 20, '#bfa982') + poly([(20, 104), (28, 95), (74, 95), (82, 104)], '#6b625c') + poly([(42, 104), (51, 90), (60, 104)], '#c9b591') + ellipse(51, 99, 2.8, 2.8, '#fffaf0') + rect(34, 115.500, 34, 2.2, '#fffaf0') + line('M36 117V112.500H66V117M42 117V112.500M48 117V112.500M54 117V112.500M60 117V112.500', '#fffaf0', .9) + ''.join(rect(26 + i * 9, y, 4.5, 7, '#4a4f55') for i in range(6) for y in (107, 121)) + line('M28 95V90M73 95V90', '#6b625c', 3)
        + f'<path fill="#7fa152" d="M-4 134Q60 128 190 134V258H-4Z"/><path fill="#93b45c" d="M30 140H150Q182 170 176 258H8Q6 180 30 140Z"/>' + ellipse(70, 144, 32, 6, '#b5cf72') + flag(72, 144) + line('M-4 166Q90 160 190 168', '#cdbf97', 3)
        + line('M196 184C150 178 112 184 100 204S92 236 84 262', '#8f836f', 23) + line('M196 184C150 178 112 184 100 204S92 236 84 262', '#3f86a0', 17) + footbridge(97, 211, 112, 15, '#a89a82', '#cabd9f'))),
    'KS': ('Royal|County Down', 'Northern Ireland', ('day', 'links', lambda r, k: ridge([(-12, 104), (14, 92), (36, 96), (56, 84), (74, 92), (100, 100)], '#8496aa') + ridge([(56, 112), (84, 84), (112, 52), (126, 46), (142, 54), (168, 84), (198, 100)], '#5d7189') + ridge([(112, 110), (126, 78), (134, 60), (150, 74), (176, 100), (198, 108)], '#506379') + ridge([(-12, 108), (20, 104), (50, 112), (90, 108), (112, 113), (134, 120)], '#6c8095') + turf('#8f9a4e', 118) + rect(42, 102, 52, 26, '#a0553f') + poly([(40, 102), (46, 93), (90, 93), (96, 102)], '#5a3a34') + rect(62, 84, 11, 44, '#a0553f') + poly([(60.5, 84), (67.5, 68), (74.5, 84)], '#5a3a34') + ''.join(rect(46 + i * 7, y, 3, 5, '#f0dcc0') for i in (0, 1, 4, 5, 6) for y in (106, 116)) + rect(65.5, 120, 4, 8, '#5a3a34') + rect(66, 92, 3, 5, '#f0dcc0') + G(r, k) + bushes(r, 214, 250, GORSE, 34))),
    'QS': ('Royal|Dornoch', 'Scotland', ('day', 'links', lambda r, k: hills(r, 112, 30, '#7f8fa5') + sea(110, '#3a86a5') + f'<path fill="#f0dfae" d="M0 150Q60 116 186 122V150Z"/>' + G(r, k, gx=100, gy=162) + bushes(r, 150, 200, GORSE, 20, 7, 150, 190) + bushes(r, 190, 250, GORSE, 20, 7, -4, 34))),
    'JS': ('Muirfield', 'Scotland', ('grey', 'links', lambda r, k: hills(r, 112, 14, '#74888f') + sea(108, '#5c8795') + turf('#a39a4e', 126) + house(56, 137, 84, 40, '#b3a48e', '#5a5452') + G(r, k, sand=False) + ''.join(bunker(x, y, 13, 6) for x, y in ((62, 172), (160, 176), (40, 206), (128, 214), (72, 234))))),
    '10S': ('Royal|Portrush', 'Northern Ireland', ('dusk', 'links', lambda r, k: sea(108, '#44648c') + cliff('l', 112, '#6f6358', '#7f9450', 86, 168) + ruin(42, 112, 66, 42) + birds(120, 60) + G(r, k, gx=126, gy=172, y=152))),
    '9S': ('Turnberry|Ailsa', 'Scotland', ('gold', 'links', lambda r, k: sea(112, '#4a8ba0') + f'<path fill="#6f7f8e" d="M96 114Q112 76 128 78T162 114Z"/>' + cliff('l', 126, '#7b6a5b', '#7fa152', 80, 166) + rect(16, 114, 20, 13, '#fdfaf0') + poly([(14, 114), (18, 108), (34, 108), (38, 114)], '#4a5058') + lighthouse(44, 128, 74) + G(r, k, gx=128, gy=176, y=158))),
    '8S': ('Ballybunion', 'Ireland', ('teal', 'links', lambda r, k: sea(106, '#2d7c90') + hills(r, 132, 40, '#8f9a4e', 5) + hills(r, 146, 26, '#a8a559', 4) + G(r, k) + line(''.join(f'M{x} {y}q2 -8 5 -11M{x} {y}q-1 -8 -4 -10' for x, y in ((12, 220), (28, 240), (160, 226), (172, 244), (20, 190), (174, 200))), '#d9d189', 2))),
    '7S': ('North|Berwick', 'Scotland', ('day', 'links', lambda r, k: sea(108, '#3b83a3') + '<path fill="#b9b0a4" d="M104 112L112 88Q132 74 146 90L152 112Z"/><path fill="#fff" opacity=".6" d="M112 88Q132 74 146 90L138 94L122 90Z"/>' + birds(66, 66) + ground(r, k, gx=104, gy=166, shape='') + flag(110, 166) + '<path fill="#93b45c" d="M52 258C60 228 76 212 84 196H134C140 214 148 232 156 258Z"/>' + '<path fill="#a08f79" d="M-4 186Q90 180 190 188V203Q90 196 -4 202Z"/>' + line('M-4 194Q90 188 190 195' + ''.join(f'M{x} {186.5 - 3 * (1 - abs(x - 93) / 97):.1f}v7M{x + 8} {194.5 - 3 * (1 - abs(x - 85) / 97):.1f}v7' for x in range(6, 190, 16)), '#77685a', 1.3) + line('M-4 186Q90 180 190 188', '#c2b399', 2.5) + bunker(36, 222, 15, 7) + bunker(166, 232, 14, 6) + bushes(r, 226, 252, GORSE, 10, 6, -4, 30))),
    '6S': ('Carnoustie', 'Scotland', ('grey', 'links', lambda r, k: hills(r, 130, 10, '#8a946a') + turf('#8a946a', 126) + house(98, 144, 140, 56, '#f2ede0', '#4f5a62') + G(r, k, gx=100, gy=158) + line('M-6 196C40 176 60 224 110 206S170 190 196 212', '#6c5f4e', 19) + line('M-6 196C40 176 60 224 110 206S170 190 196 212', '#3f7a90', 12))),
    '5S': ('Lahinch', 'Ireland', ('pink', 'links', lambda r, k: sea(110, '#5b8ba0') + hills(r, 138, 34, '#8b9a50', 5) + poly([(142, 118), (142, 84), (145, 79), (150, 82), (153, 76), (158, 80), (158, 92), (162, 99), (161, 106), (166, 111), (167, 118)], '#8b8177') + poly([(146, 92), (148, 88), (150, 92), (150, 99), (146, 99)], '#f9d5b4') + rect(152, 102, 3, 6, '#5d564f') + G(r, k, gx=96, gy=162) + ''.join(f'<g transform="translate({x} {y}) scale({q})">' + ellipse(0, 0, 11, 6.5, '#fffdf4') + ellipse(11, -7, 4.5, 3.8, '#fffdf4') + line('M-7 4V13M-3 5V13M4 5V13M7 4V13', '#e7e0d0', 2.2) + line('M11 -10q-1 -6 -6 -7M13 -10q0 -6 -4 -8', '#6c5a48', 1.6) + '</g>' for x, y, q in ((36, 214, 1.3), (150, 222, 1))))),
    '4S': ('Cruden Bay', 'Scotland', ('teal', 'links', lambda r, k: sea(110, '#2f8095') + f'<path fill="#eddcae" d="M186 122Q90 118 40 150H186Z"/>' + cliff('l', 106, '#80705f', '#7f9450', 52) + ruin(24, 106, 38, 34) + hills(r, 156, 24, '#97a054', 4) + G(r, k, gy=172, y=154))),
    '3S': ('Royal Troon', 'Scotland', ('dusk', 'links', lambda r, k: ridge([(-12, 110), (16, 104), (40, 92), (58, 78), (70, 84), (82, 68), (96, 74), (108, 70), (126, 86), (150, 94), (176, 104), (198, 110)], '#51587d', 112) + sea(108, '#546d97') + hills(r, 146, 18, '#8a8f4c') + ground(r, k, y=152, gx=98, gy=172, shape='') + '<path fill="#8fae58" d="M34 206C40 168 66 155 100 155S160 168 166 206C130 222 70 222 34 206Z"/>' + ellipse(100, 171, 27, 8, '#b5cf72') + ''.join(bunker(x, y, w, h) for x, y, w, h in ((56, 186, 12, 7), (88, 200, 15, 8), (132, 196, 13, 7), (150, 182, 9, 6))) + flag(102, 170) + bushes(r, 226, 252, GORSE, 18))),
    '2S': ('Old Head', 'Ireland', ('day', 'links', lambda r, k: sea(98, '#24789c') + bluff([(30, 122), (58, 127), (88, 125), (118, 129), (150, 128), (190, 138)], [(22, 150), (54, 156), (86, 152), (116, 158), (140, 166), (150, 190)], '#746557')
        + '<path fill="#6d9a50" d="M30 122Q52 106 96 107T190 112V138L150 128L118 129L88 125L58 127Z"/>' + lighthouse(62, 116, 56, 'kinsale') + '<path fill="#b5cf72" d="M118 120Q150 112 176 122T150 124Z" opacity=".7"/>'
        + bluff([(-4, 206), (26, 202), (62, 196), (100, 184), (134, 168), (158, 146)], [(-4, 232), (22, 226), (54, 220), (88, 206), (120, 188), (146, 160)], '#746557')
        + '<path fill="#7fa152" d="M-4 206L26 202L62 196L100 184L134 168L158 146L150 128L192 132V258H-4Z"/>' + '<path fill="#93b45c" d="M60 258Q96 222 150 190T176 140L190 140V220Q150 232 130 258Z"/>' + ellipse(118, 206, 36, 10, '#b5cf72') + bunker(64, 222, 16, 6) + flag(122, 206) + birds(96, 76))),
    # Hearts: the United States.
    'AH': ('Augusta|National', 'Georgia', ('day', 'park', lambda r, k: turf('#2f7a48', 124) + trees(r, tall, 140, 7, 92) + azaleas(r, [(6.0, 137, '#d94f86', '#f08bb0'), (20.5, 140, '#e2608f', '#f6a5c2'), (35.0, 140, '#f3e9ee', '#ffffff'), (49.5, 137, '#c93f74', '#e97aa6'), (64.0, 138, '#c93f74', '#e97aa6'), (78.5, 140, '#d94f86', '#f08bb0'), (93.0, 138, '#e2608f', '#f6a5c2'), (107.5, 140, '#f3e9ee', '#ffffff'), (122.0, 140, '#f3e9ee', '#ffffff'), (136.5, 137, '#c93f74', '#e97aa6'), (151.0, 140, '#d94f86', '#f08bb0'), (165.5, 137, '#e2608f', '#f6a5c2'), (180.0, 138, '#e2608f', '#f6a5c2')], 8) + ground(r, k, gx=124, gy=158, shape='') + bunker(112, 169, 15, 5) + bunker(160, 148, 12, 4) + flag(132, 158)
        + line('M198 186C150 180 96 180 74 200S58 236 50 264', '#256b45', 24) + line('M198 186C150 180 96 180 74 200S58 236 50 264', '#2f7291', 19) + line('M120 184h16M150 186h14M60 232q4 -3 8 0', '#fff', 1.4, 'opacity=".6"') + footbridge(69, 212, 104, 13, '#b9ab92', '#d8ccb4') + azaleas(r, [(104, 232, '#d94f86', '#f08bb0'), (122, 232, '#c93f74', '#e97aa6'), (140, 232, '#f3e9ee', '#ffffff'), (158, 232, '#e2608f', '#f6a5c2'), (176, 232, '#d94f86', '#f08bb0'), (113, 243, '#f3e9ee', '#ffffff'), (131, 243, '#e2608f', '#f6a5c2'), (149, 243, '#d94f86', '#f08bb0'), (167, 243, '#c93f74', '#e97aa6'), (185, 243, '#f3e9ee', '#ffffff'), (104, 254, '#d94f86', '#f08bb0'), (122, 254, '#c93f74', '#e97aa6'), (140, 254, '#f3e9ee', '#ffffff'), (158, 254, '#e2608f', '#f6a5c2'), (176, 254, '#d94f86', '#f08bb0')], 10))),
    'KH': ('Pine Valley', 'New Jersey', ('teal', 'pine', lambda r, k: trees(r, pine, 142, 10, 70) + rect(0, 138, PW, 120, '#e3cc92') + bushes(r, 142, 250, ['#4c7044', '#6d8a4c', '#a68b52'], 44, 5) + blob([(60, 164), (112, 148), (162, 164), (140, 180), (84, 180)], '#589a53') + ellipse(112, 164, 36, 10, '#98cc6c') + flag(116, 164) + blob([(20, 226), (70, 208), (130, 218), (120, 244), (50, 250)], '#589a53'))),
    'QH': ('Cypress|Point', 'California', ('gold', 'links', lambda r, k: sea(106, '#2f8196') + cliff('r', 136, '#a08b72', '#7fa152', 116, 186, 20) + bunker(108, 150, 10, 4) + bunker(162, 146, 12, 4) + ellipse(132, 145, 24, 5, '#b5cf72') + flag(132, 144) + ellipse(56, 178, 9, 5, '#8a7762') + line('M44 182q12 4 25 0', '#fff', 2) + bluff([(-4, 212), (34, 208), (70, 216), (92, 234), (104, 256)], [(-4, 232), (34, 232), (64, 238), (84, 254), (92, 262)], '#a08b72') + '<path fill="#7fa152" d="M-4 200Q40 194 76 210T108 262H-4Z"/>' + cypress(40, 216, 92))),
    'JH': ('Pebble Beach', 'California', ('day', 'park', lambda r, k: hills(r, 108, 26, '#6e8ba0') + sea(106, '#2a7ba0') + f'<path fill="#8d7b69" d="M186 128L112 136Q92 150 104 170Q80 186 92 206Q66 226 70 254H186Z"/><path fill="#4c9c57" d="M186 122L116 130Q98 144 112 164Q90 180 102 200Q78 220 84 254H186Z"/>' + ellipse(142, 140, 27, 7, '#8bc96a') + flag(142, 140) + bunker(134, 158, 13, 5) + bunker(166, 154, 10, 5) + cypress(150, 214, 50) + line('M72 182q-8 8 -18 2M78 214q-10 8 -20 2M92 158q-8 6 -16 2', '#fff', 3))),
    '10H': ('Shinnecock|Hills', 'New York', ('gold', 'links', lambda r, k: hills(r, 132, 26, '#b09a55') + turf('#b09a55', 112) + house(98, 122, 90, 40, '#a58a68', '#5e4a3c') + G(r, k, gx=80, gy=166) + line(''.join(f'M{x} {y}q3 -12 8 -16M{x} {y}q0 -12 -4 -16' for x, y in ((10, 250), (30, 238), (150, 246), (170, 232), (132, 254), (54, 254))), '#e3cb82', 2.4))),
    '9H': ('Merion|East', 'Pennsylvania', ('teal', 'park', lambda r, k: turf('#2f7a48', 122) + trees(r, oak, 140, 6, 66) + ground(r, k, gx=100, gy=156, shape='') + bunker(50, 162, 14, 5) + bunker(152, 160, 14, 5) + blob([(6, 206), (40, 184), (96, 178), (152, 184), (182, 206), (150, 236), (90, 244), (34, 236)], '#8f8371') + blob([(22, 214), (52, 200), (98, 196), (146, 202), (168, 216), (140, 232), (90, 238), (42, 232)], '#d9c48f') + line('M34 190l-3 13M58 184l-1 14M84 180l1 13M112 180l-1 13M138 184l3 14M160 192l2 14', '#5f5548', 2, 'opacity=".7"') + bushes(r, 204, 232, ['#3f7a44', '#6d8a4c', '#8a7a3c'], 20, 6, 34, 154) + line('M104 156V122', '#fff', 2) + ellipse(104, 118, 5, 8, '#c43b33') + line('M100 116H108M100 121H108', '#f3c9a0', 1.2))),
    '8H': ('Oakmont', 'Pennsylvania', ('day', 'park', lambda r, k: hills(r, 130, 22, '#3f8a56') + turf('#2f7a48', 126) + oak(6, 138, 44) + oak(176, 142, 50) + house(62, 137, 84, 38, '#f2ecdc', '#3f6b52') + G(r, k, gx=126, gy=156, sand=False) + blob([(16, 196), (92, 184), (174, 200), (166, 240), (90, 248), (20, 240)], '#f3e2b3') + ''.join(blob([(28 + i * 22, 200 - i % 2 * 3), (38 + i * 22, 198), (40 + i * 22, 236), (30 + i * 22, 238)], '#4c9c57') for i in range(6)))),
    '7H': ('National|Golf Links', 'New York', ('pink', 'links', lambda r, k: sea(110, '#5f93a5') + hills(r, 138, 24, '#99a056', 5) + windmill(48, 134, 76) + G(r, k, gx=124, gy=160))),
    '6H': ('Sand Hills', 'Nebraska', ('dusk', 'sand', lambda r, k: hills(r, 122, 26, '#a98d63', 6) + hills(r, 140, 28, '#c2a368', 5) + G(r, k, sand=False) + blob([(24, 170), (52, 160), (66, 176), (44, 190), (20, 186)], '#f6e7bd') + blob([(140, 178), (172, 168), (184, 190), (158, 198)], '#f6e7bd') + line(''.join(f'M{x} {y}q3 -9 7 -11M{x} {y}q-1 -9 -5 -11' for x, y in ((14, 214), (30, 240), (160, 236), (174, 216), (146, 250))), '#7e6a3c', 2.2))),
    '5H': ('Pinehurst|No. 2', 'North Carolina', ('gold', 'sand', lambda r, k: turf('#6e7a40', 126) + trees(r, tall, 146, 8, 100) + ground(r, k, y=146, gx=100, gy=176, shape='') + '<path fill="#78a453" d="M14 204C40 176 70 163 102 163S164 176 184 204C150 220 50 220 14 204Z"/>' + ellipse(102, 174, 42, 9, '#b4d275') + bunker(44, 200, 17, 7) + bunker(154, 202, 17, 7) + flag(106, 173) + bushes(r, 218, 252, ['#8a7a3c', '#a08a48', '#6e7a40'], 24, 6))),
    '4H': ('Pacific|Dunes', 'Oregon', ('dusk', 'links', lambda r, k: sea(100, '#4f6f97') + cliff('r', 128, '#c0a27c', '#7fa152', 118, 200, 24) + bunker(158, 140, 14, 5) + ellipse(112, 141, 28, 6, '#b5cf72') + flag(110, 140) + '<path fill="#e3cfa0" d="M58 258Q74 220 100 198L190 196V258Z"/>' + '<path fill="#a39a4e" d="M-4 200Q30 196 62 212T190 220V258H-4Z"/>' + bushes(r, 214, 252, GORSE, 40, 7))),
    '3H': ('TPC|Sawgrass', 'Florida', ('day', 'tropic', lambda r, k: trees(r, oak, 118, 6, 48, c='#2b6d4b') + rect(0, 112, PW, 12, '#43a860') + sea(122, '#2d7fa0') + ellipse(96, 178, 48, 17, '#7c6142') + ellipse(96, 173, 48, 16, '#43a860') + ellipse(96, 172, 38, 11, '#97d670') + bunker(84, 183, 9, 3) + flag(104, 171, 36) + line('M112 206h20M130 222h26M14 196h18', '#fff', 1.6, 'opacity=".5"') + '<path fill="#7c6142" d="M-4 222Q40 212 74 226T108 262H-4Z"/>' + line('M62 187C60 200 50 210 44 226', '#7c6142', 13) + line('M62 184C60 197 50 207 44 224', '#43a860', 11) + line('M62 184C60 197 50 207 44 224', '#d9cfb4', 3.5) + '<path fill="#43a860" d="M-4 218Q40 208 72 222T104 262H-4Z"/>' + line('M44 217C40 228 26 238 20 260', '#d9cfb4', 4))),
    '2H': ('Bethpage|Black', 'New York', ('grey', 'park', lambda r, k: hills(r, 126, 16, '#5f9a68') + turf('#2f7a48', 128) + trees(r, oak, 137, 7, 52) + G(r, k, gx=112, gy=152, sand=False) + ''.join(blob(p, '#f3e2b3', 'stroke="#c9a95e" stroke-width="2.5"') for p in ([(50, 168), (80, 162), (104, 170), (92, 184), (58, 184)], [(116, 178), (150, 168), (178, 182), (150, 196)], [(14, 200), (48, 194), (64, 212), (30, 222)])) + rect(118, 206, 4, 40, '#6b4d35') + rect(158, 206, 4, 40, '#6b4d35') + rect(108, 200, 64, 26, '#f7f1df', 'stroke="#22402f" stroke-width="2.5" rx="2"') + line('M116 208H164M116 213.500H164M124 219H156', '#22402f', 2))),
    # Clubs: England, Wales and the rest of Europe.
    'AC': ('Sunningdale|Old Course', 'England', ('gold', 'heath', lambda r, k: turf('#5d7a44', 126) + trees(r, pine, 138, 6, 58) + house(52, 138, 62, 34, '#f4ead4', '#8c4b38') + G(r, k, gx=104, gy=162) + oak(156, 160, 96) + bushes(r, 206, 250, HEATHER, 46, 7))),
    'KC': ('Royal|Birkdale', 'England', ('day', 'links', lambda r, k: hills(r, 134, 24, '#8f9a4e') + turf('#8f9a4e', 124) + rect(48, 100, 92, 32, '#fdfbf4') + rect(74, 86, 44, 16, '#fdfbf4') + rect(92, 74, 8, 14, '#fdfbf4') + line('M50 110H138M50 121H138M76 94H116', '#4e7283', 4) + hills(r, 156, 26, '#a39a4e', 3) + G(r, k, gy=170, y=158))),
    'QC': ('Royal|St George\'s', 'England', ('teal', 'links', lambda r, k: sea(112, '#4c8c9c') + hills(r, 142, 26, '#99a056', 5) + rect(28, 122, 40, 20, '#f3ead5') + poly([(18, 124), (34, 98), (62, 98), (78, 124)], '#b18a4a') + line('M34 102V120M44 100V121M54 102V121', '#8c6a34', 1.5) + rect(44, 130, 8, 12, '#5d4636') + G(r, k, gx=118, gy=166))),
    'JC': ('Morfontaine', 'France', ('pink', 'heath', lambda r, k: trees(r, tall, 142, 9, 104, c='#36634a') + G(r, k, gx=96, gy=162) + ''.join(ellipse(x, y, a, a * .6, '#a7a096') + ellipse(x - 2, y - 2, a * .6, a * .3, '#c3bdb2') for x, y, a in ((22, 196, 14), (36, 204, 9), (166, 200, 13))) + bushes(r, 214, 252, HEATHER, 38, 7))),
    '10C': ('Swinley|Forest', 'England', ('teal', 'heath', lambda r, k: turf('#2f5f45', 104) + trees(r, pine, 128, 9, 66, c='#3a6f57') + trees(r, pine, 140, 11, 84, c='#23503d') + bushes(r, 134, 146, ['#c04f8a', '#d873a4', '#8f3a74'], 34, 7) + G(r, k, gx=100, gy=164) + bushes(r, 212, 252, HEATHER, 40, 7))),
    '9C': ('Royal Lytham|and St Annes', 'England', ('grey', 'links', lambda r, k: turf('#8a946a', 124) + house(100, 142, 128, 58, '#a85c45', '#4d4644') + ellipse(100, 96, 6, 6, '#fff8e6', 'stroke="#3a3331" stroke-width="1.5"') + line('M100 96V92M100 96H103', '#3a3331', 1.3) + G(r, k, gx=100, gy=156, sand=False) + ''.join(bunker(x, y, 13, 6) for x, y in ((50, 162), (152, 162), (72, 180), (124, 182), (34, 200), (96, 208), (156, 210), (62, 234), (130, 238))))),
    '8C': ('Valderrama', 'Spain', ('gold', 'park', lambda r, k: peaks(r, 134, 48, '#b48a72', None, 4) + turf('#4c9c57', 124) + house(50, 137, 70, 36, '#fffaf0', '#c0673f') + G(r, k, gx=106, gy=160) + ''.join(line(f'M{x} {y}C{x - 6} {y - 20} {x + 10} {y - 30} {x + 2} {y - 48}M{x + 3} {y - 28}L{x + 20} {y - 48}', '#8d4f33', 5) + ''.join(ellipse(x + a, y - b, 19, 11, '#4e6f45') for a, b in ((-12, 50), (10, 58), (24, 48))) for x, y in ((166, 200), (22, 226))))),
    '7C': ('Royal|Porthcawl', 'Wales', ('dusk', 'links', lambda r, k: sea(100, '#4b6b98', 160) + ''.join(poly([(x, y), (x, y - q), (x + q * .7, y)], '#fff6e2') + poly([(x - 2, y), (x - 2, y - q * .8), (x - q * .4, y)], '#f3cf9f') + poly([(x - q * .5, y + 2), (x + q * .8, y + 2), (x + q * .5, y + 7), (x - q * .3, y + 7)], '#7a3c37') for x, y, q in ((64, 118, 28), (130, 110, 18))) + G(r, k, gx=100, gy=166, y=146) + bushes(r, 220, 252, GORSE, 24))),
    '6C': ('Royal|Liverpool', 'England', ('pink', 'links', lambda r, k: hills(r, 112, 24, '#8a7f9c') + sea(110, '#7a9cae', 140) + rect(0, 124, PW, 30, '#e8d3a3') + G(r, k, y=138, gy=160, sand=False) + bunker(60, 172, 14, 7) + bunker(158, 176, 14, 7) + ''.join(bunker(x, y, 12, 6) for x, y in ((34, 212), (146, 222))))),
    '5C': ('Woodhall Spa|Hotchkin', 'England', ('day', 'heath', lambda r, k: ''.join(line(f'M{x} 146V{h}', '#f7f4ec', 4) + line(f'M{x - 2} {h + 24}h4M{x - 2} {h + 44}h3', '#6d6a66', 1.3) + ellipse(x, h + 4, 17, 21, '#7faa57') + ellipse(x + 8, h + 14, 12, 14, '#93b963') for x, h in ((14, 82), (44, 92), (146, 86), (176, 78))) + G(r, k, gx=98, gy=160, sand=False) + ''.join(blob([(x, y), (x + 26, y - 6), (x + 50, y + 2), (x + 44, y + 26), (x + 8, y + 26)], '#8a6a4c') + blob([(x + 6, y + 14), (x + 26, y + 10), (x + 46, y + 16), (x + 40, y + 26), (x + 10, y + 26)], '#f3e2b3') for x, y in ((26, 178), (118, 184))) + bushes(r, 224, 252, HEATHER, 32, 7))),
    '4C': ('Ganton', 'England', ('gold', 'links', lambda r, k: hills(r, 126, 26, '#8f9d62') + turf('#7f8f4e', 128) + trees(r, pine, 142, 9, 46) + G(r, k, gx=88, gy=160, sand=False) + bushes(r, 146, 160, GORSE, 12, 7, -4, 34) + bushes(r, 146, 160, GORSE, 12, 7, 146, 190) + bunker(36, 182, 22, 10) + bunker(146, 186, 26, 12) + bunker(74, 214, 26, 10) + bushes(r, 232, 252, GORSE, 26, 8))),
    '3C': ('Wentworth|West', 'England', ('day', 'park', lambda r, k: turf('#2f7a48', 124) + trees(r, oak, 138, 5, 66) + turf('#4c9c57', 132) + castle(92, 144, 92, 46, '#f1ead9') + G(r, k, gx=104, gy=166, y=146) + bushes(r, 228, 252, ['#a34a86', '#c66fa5', '#3b6b43'], 32, 8) + oak(8, 220, 88))),
    '2C': ('Royal Hague', 'Netherlands', ('teal', 'links', lambda r, k: hills(r, 128, 40, '#a8ad6c', 4) + hills(r, 142, 34, '#93a05a', 5) + trees(r, pine, 146, 4, 56, 0, 62) + trees(r, pine, 146, 3, 46, 142, 190) + G(r, k, gx=100, gy=164) + line(''.join(f'M{x} {y}q3 -10 8 -13M{x} {y}q-1 -10 -5 -13M{x} {y}v-13' for x, y in ((12, 196), (26, 216), (168, 204), (176, 226), (14, 240), (152, 246), (40, 250))), '#d9d189', 2.2))),
    # Diamonds: the rest of the world.
    'AD': ('Royal|Melbourne', 'Australia', ('gold', 'sand', lambda r, k: trees(r, gum, 142, 6, 78) + ground(r, 'park', gx=108, gy=160) + ''.join(blob(p, '#f6e6ba', 'stroke="#b9924f" stroke-width="2"') for p in ([(30, 168), (58, 160), (72, 172), (64, 188), (36, 186)], [(132, 176), (166, 164), (184, 180), (160, 196)], [(66, 194), (100, 186), (120, 200), (92, 214)])) + flag(112, 160))),
    'KD': ('Tara Iti', 'New Zealand', ('teal', 'sand', lambda r, k: sea(100, '#2a8c9c') + f'<path fill="#567a78" d="M118 102Q128 80 142 84T172 102Z"/><path fill="#567a78" d="M20 102Q30 90 46 102Z"/>' + hills(r, 142, 22, '#e2cd97', 6) + G(r, k, sand=False) + line(''.join(f'M{x} {y}q3 -10 8 -13M{x} {y}q-1 -10 -5 -13M{x} {y}v-13' for x, y in ((18, 178), (34, 214), (162, 188), (172, 222), (14, 244), (150, 246))), '#8a9148', 2.2))),
    'QD': ('Kingston|Heath', 'Australia', ('day', 'sand', lambda r, k: trees(r, gum, 144, 5, 92) + bushes(r, 136, 148, ['#5f7f5a', '#7b8f58'], 24, 8) + ground(r, 'pine', gx=100, gy=162) + ''.join(blob([(x, y), (x + 16, y - 6), (x + 32, y), (x + 26, y + 14), (x + 6, y + 13)], '#f6e6ba', 'stroke="#b9924f" stroke-width="2"') for x, y in ((38, 170), (62, 186), (124, 176), (142, 196), (30, 206))) + flag(104, 162))),
    'JD': ('Cape Wickham', 'Australia', ('dusk', 'links', lambda r, k: sea(110, '#3f6d97') + cliff('r', 120, '#80705f', '#8f9a4e', 96, 164) + lighthouse(142, 122, 100) + G(r, k, gx=70, gy=182, y=166))),
    '10D': ('Cabot Cliffs', 'Canada', ('pink', 'links', lambda r, k: sea(100, '#3f7f9c') + cliff('r', 126, '#c2ab8a', '#7fa152', 108, 190, 18) + bunker(166, 136, 11, 4) + ellipse(124, 135, 26, 5, '#b5cf72') + flag(124, 134) + cliff('l', 194, '#c2ab8a', '#7fa152', 88, 262, 22) + ellipse(34, 205, 22, 5, '#93b45c') + birds(50, 70))),
    '9D': ('Hirono', 'Japan', ('pink', 'pine', lambda r, k: hills(r, 126, 30, '#9b8ba0') + trees(r, pine, 142, 5, 48) + G(r, k, gx=112, gy=158) + f'<path fill="#3b7f8f" d="M-4 206Q80 188 190 208V254H-4Z"/>' + line('M24 197C34 180 14 170 34 142', '#6b4632', 5) + ''.join(ellipse(x, y, w, 8, '#2a5b43') for x, y, w in ((18, 166, 22), (46, 152, 22), (32, 136, 19))) + ellipse(120, 226, 14, 4, '#589a53') + ellipse(150, 238, 10, 3, '#589a53'))),
    '8D': ('Barnbougle|Dunes', 'Australia', ('day', 'links', lambda r, k: hills(r, 104, 18, '#7b93a8') + sea(102, '#2f86a0') + '<path fill="#e0ca92" d="M-4 158C6 132 20 114 34 115S58 138 72 139S90 108 106 108S130 138 144 139S160 118 172 118S188 130 194 140V170H-4Z"/>' + '<path fill="#a5a75c" d="M8 138C16 122 24 114 34 115S52 130 60 136Q44 128 34 130T8 138ZM84 128C92 112 98 108 106 108S122 124 132 134Q116 122 106 122T84 128ZM154 130Q162 118 172 118T194 136Q180 126 154 130Z"/>' + G(r, k, gx=96, gy=168, y=152) + bunker(100, 206, 30, 11) + line(''.join(f'M{x} {y}q3 -10 8 -13M{x} {y}q-1 -10 -5 -13' for x, y in ((18, 200), (34, 236), (164, 206), (172, 240))), '#8a9148', 2.2))),
    '7D': ('Cape|Kidnappers', 'New Zealand', ('gold', 'links', lambda r, k: sea(92, '#2c86a3') + ''.join(bluff([(-4, y + 20), (w * .25, y + 22), (w * .5, y + 19), (w * .74, y + 17), (w * .92, y + 11), (w, y + 4)], [(-4, y + 20 + d), (w * .25, y + 24 + d), (w * .52, y + 19 + d), (w * .78, y + 18 + d), (w * .98, y + 9 + d), (w + 9, y + d * .8)], '#d9c4a0') + f'<path fill="{g}" d="M-4 {y - 7}Q{w * .5:g} {y - 9} {w * .86:g} {y - 3}Q{w} {y} {w} {y + 4}L{w * .92:g} {y + 11}L{w * .74:g} {y + 17}L{w * .5:g} {y + 19}L{w * .25:g} {y + 22}L-4 {y + 20}Z"/>' for y, w, d, g in ((112, 92, 18, '#6d9a50'), (144, 156, 32, '#7fa152')))
        + '<path fill="#93b45c" d="M-4 146Q60 142 128 148T60 157T-4 160Z"/>' + ellipse(124, 149, 22, 5, '#b5cf72') + bunker(88, 158, 9, 3) + flag(126, 148) + bluff([(190, 214), (150, 212), (110, 214), (74, 220), (44, 234), (34, 250)], [(190, 240), (146, 240), (104, 244), (66, 250), (36, 258), (26, 262)], '#d9c4a0') + '<path fill="#7fa152" d="M190 196Q120 194 78 206T30 262H190Z"/>' + '<path fill="#93b45c" d="M190 206Q130 206 104 222T84 262H190Z"/>' + bunker(146, 228, 17, 7))),
    '6D': ('Banff Springs', 'Canada', ('day', 'pine', lambda r, k: peaks(r, 130, 104, '#7b8fa3', '#fff', 3) + turf('#33634a', 122) + trees(r, pine, 134, 12, 34) + chateau(58, 138) + trees(r, pine, 146, 3, 20, -6, 14) + trees(r, pine, 146, 5, 24, 112, 190) + G(r, k, gx=120, gy=160) + line('M-6 232C40 212 80 246 120 226S180 220 196 214', '#3d93ad', 20) + line('M10 228q10 -4 20 0M90 236q12 -2 20 -8', '#fff', 1.6))),
    '5D': ('Casa de Campo|Teeth of the Dog', 'Dominican Republic', ('teal', 'tropic', lambda r, k: sea(104, '#1c93a8') + f'<path fill="#4b4a47" d="M186 146L96 150L88 160L104 168L80 178L96 192L66 204L84 222L60 254H186Z"/><path fill="#43a860" d="M186 140L108 145L112 166L98 180L108 194L84 206L98 224L82 254H186Z"/>' + ellipse(140, 152, 28, 7, '#97d670') + flag(136, 152) + bunker(132, 172, 14, 5) + palm(160, 200, 84) + palm(136, 232, 58) + line('M74 170q-10 6 -20 0M60 200q-10 6 -20 0', '#fff', 3))),
    '4D': ('Kawana|Fuji Course', 'Japan', ('pink', 'pine', lambda r, k: poly([(10, 116), (80, 44), (94, 42), (106, 44), (180, 116)], '#6b7fa6') + poly([(58, 66), (80, 44), (94, 42), (106, 44), (130, 66), (116, 62), (106, 74), (94, 62), (82, 76), (72, 62)], '#fff') + ridge([(-12, 108), (20, 103), (54, 107), (90, 102), (128, 107), (164, 101), (198, 106)], '#54698c', 118) + sea(112, '#4a86a6') + G(r, k, gx=106, gy=164, y=146) + trees(r, tall, 196, 2, 72, 0, 44) + trees(r, tall, 212, 1, 80, 150, 186))),
    '3D': ('Mid Ocean|Club', 'Bermuda', ('day', 'tropic', lambda r, k: sea(98, '#1fa3b5') + f'<path fill="#f3c9b8" d="M0 138Q70 112 186 130V150H0Z"/>' + turf('#6fb06a', 126) + house(150, 146, 52, 34, '#f2a7a0', '#fff', False) + G(r, k, gx=92, gy=164) + palm(26, 200, 76) + bushes(r, 226, 252, ['#e2608f', '#f08bb0', '#1f6e46'], 28, 7))),
    '2D': ('Yas Links', 'United Arab Emirates', ('dusk', 'sand', lambda r, k: rect(0, 110, PW, 8, '#8a6a7c') + ''.join(rect(x, 112 - h, w, h, '#f1e2cf') + line(''.join(f'M{x + 2} {112 - h + 3 + j * 4:g}H{x + w - 2}' for j in range(int((h - 2) // 4))), '#8a7f95', 1.2) for x, w, h in ((4, 20, 13), (26, 16, 18), (44, 22, 12))) + '<path fill="#c8313b" d="M74 112Q84 104 98 103L116 97Q126 94 136 97L154 103Q170 104 182 112Z"/><path fill="#e4565c" d="M98 103L116 97Q126 94 136 97L154 103Q126 99 98 103Z"/>' + line('M92 109Q126 103 166 109', '#8f1f2b', 1.4) + sea(114, '#48628f') + G(r, k, gy=166, y=146) + palm(20, 206, 70) + palm(166, 214, 60))),
}
def courses(rank, s, four):
    title, place, spec = COURSES[rank + s]
    return frame(rank, s, four, course(title, spec), title, place)

# ---- Famous holes, drawn by pencil_art.py from their real outlines in real_holes.json.
HOLES = {  # hole number, par, its name if it has one, and the kind of ground
    'AH': ('TPC Sawgrass', 17, 3, '', 'park'),
    'KH': ('Cypress Point', 16, 3, '', 'links'),
    'QH': ('Augusta National', 12, 3, 'Golden Bell', 'park'),
    'JH': ('Pebble Beach', 7, 3, '', 'links'),
    '10H': ('Merion East', 17, 3, '', 'park'),
    '9H': ('Riviera', 6, 3, '', 'park'),
    '8H': ('Kiawah Island Ocean Course', 17, 3, '', 'sand'),
    '7H': ('Whistling Straits', 17, 3, 'Pinched Nerve', 'dune'),
    '6H': ('TPC Scottsdale', 16, 3, '', 'desert'),
    '5H': ('Fishers Island', 5, 3, 'Biarritz', 'links'),
    '4H': ("Coeur d'Alene", 14, 3, '', 'pine'),
    '3H': ('Mauna Kea', 3, 3, '', 'rock'),
    '2H': ('Pine Valley', 10, 3, '', 'sand'),
    'AD': ('Royal Troon', 8, 3, 'Postage Stamp', 'links'),
    'KD': ('Royal Portrush', 16, 3, 'Calamity Corner', 'dune'),
    'QD': ('North Berwick', 15, 3, 'Redan', 'links'),
    'JD': ('Turnberry Ailsa', 9, 3, '', 'links'),
    '10D': ('Lahinch', 5, 3, 'Dell', 'dune'),
    '9D': ('Cabot Cliffs', 16, 3, '', 'links'),
    '8D': ('Banff Springs', 4, 3, "Devil's Cauldron", 'pine'),
    '7D': ('Casa de Campo, Teeth of the Dog', 16, 3, '', 'rock'),
    '6D': ('Barnbougle Dunes', 7, 3, '', 'dune'),
    '5D': ('Royal Melbourne West', 5, 3, '', 'rock'),
    '4D': ('Vale do Lobo', 16, 3, '', 'pine'),
    '3D': ('Tralee', 3, 3, '', 'links'),
    '2D': ('Augusta National', 16, 3, 'Redbud', 'park'),
    'AS': ('St Andrews Old Course', 17, 4, 'Road Hole', 'links'),
    'KS': ('Carnoustie', 18, 4, 'Home', 'links'),
    'QS': ('Merion East', 16, 4, 'Quarry', 'park'),
    'JS': ('Pebble Beach', 8, 4, '', 'links'),
    '10S': ('Riviera', 10, 4, '', 'park'),
    '9S': ('Royal County Down', 9, 4, '', 'links'),
    '8S': ('Augusta National', 11, 4, 'White Dogwood', 'park'),
    '7S': ('The Belfry, Brabazon', 10, 4, '', 'park'),
    '6S': ('Harbour Town', 18, 4, '', 'park'),
    '5S': ('Oakmont', 3, 4, '', 'park'),
    '4S': ('Le Golf National, Albatros', 18, 4, '', 'links'),
    '3S': ('Old Head', 4, 4, '', 'links'),
    '2S': ('Pine Valley', 13, 4, '', 'sand'),
    'AC': ('Augusta National', 13, 5, 'Azalea', 'park'),
    'KC': ('Pebble Beach', 18, 5, '', 'links'),
    'QC': ('Pine Valley', 7, 5, '', 'sand'),
    'JC': ('Bethpage Black', 4, 5, '', 'park'),
    '10C': ('Lahinch', 4, 5, 'Klondyke', 'dune'),
    '9C': ('Waterville', 11, 5, 'Tranquility', 'links'),
    '8C': ('Old Head', 12, 5, '', 'links'),
    '7C': ('Pikewood National', 8, 5, '', 'pine'),
    '6C': ('Sheep Ranch', 1, 5, '', 'dune'),
    '5C': ('Kiawah Island Ocean Course', 2, 5, '', 'sand'),
    '4C': ('Sand Hills', 1, 5, '', 'dune'),
    '3C': ('Shinnecock Hills', 16, 5, '', 'links'),
    '2C': ('Baltusrol Lower', 17, 5, '', 'park'),
}
def ball(x, y, r):
    dots = ''.join(ellipse(round(x + dx * r * .2 + (r * .1 if dy % 2 else 0), 1), round(y + dy * r * .175, 1), r * .062, r * .062, '#c9d1cc') for dy in range(-4, 5) for dx in range(-4, 5) if ((dx + (.5 if dy % 2 else 0)) * .2) ** 2 + (dy * .175) ** 2 < .66)
    return ellipse(x, y, r, r, '#fff') + dots
def courses_back():
    stripes = ''.join(poly([(x, 0), (x + 24, 0), (x - 176, 350), (x - 200, 350)], '#24614a') for x in range(24, 460, 48))
    return card(f'<defs><clipPath id="c"><rect x="11" y="11" width="228" height="328" rx="7"/></clipPath></defs><g clip-path="url(#c)">{rect(0, 0, 250, 350, PINE)}{stripes}</g><rect x="18" y="18" width="214" height="314" rx="4" fill="none" stroke="#e6c36a" stroke-width="2"/>{ellipse(125, 175, 66, 66, PINE, 'stroke="#e6c36a" stroke-width="3"')}{ball(125, 175, 48)}', CREAM)
