"""Two golf decks: 52 courses as small travel posters, and the layouts of 52 famous holes.
All of it is original artwork. The holes are impressions, not surveyed maps."""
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
def bushes(r, y0, y1, colors, n=26, size=6, x0=0, x1=PW):
    return ''.join(ellipse(round(r.uniform(x0, x1)), round(r.uniform(y0, y1)), round(size * r.uniform(.7, 1.3), 1), round(size * r.uniform(.45, .8), 1), r.choice(colors)) for _ in range(n))
def lighthouse(x, y, h, stripe=None):
    w = h * .12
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
def bridge(x, y, w, c='#b7a88e'):
    return f'<path fill="{c}" d="M{x - w / 2} {y}V{y - 7}Q{x} {y - w * .42:g} {x + w / 2} {y - 7}V{y}H{x + w * .24:g}Q{x} {y - w * .34:g} {x - w * .24:g} {y}Z"/>' + line(f'M{x - w / 2} {y - 7}Q{x} {y - w * .42:g} {x + w / 2} {y - 7}', '#fff', 1.2, 'opacity=".6"')
def bunker(x, y, w, h):
    return ellipse(x, y, w, h, '#8a7646') + ellipse(x, y + h * .18, w * .94, h * .8, '#f3e2b3')
def cliff(side, top, c='#8d7b69', grass='#6d9a50', reach=80):
    x = (lambda v: v) if side == 'l' else (lambda v: PW - v)
    return poly([(x(0), top), (x(reach), top + 4), (x(reach - 8), top + 22), (x(reach - 3), top + 40), (x(reach - 18), 254), (x(0), 254)], c) + line(f'M{x(reach - 22)} {top + 14}V{top + 44}M{x(reach - 44)} {top + 16}V{top + 38}M{x(reach - 60)} {top + 18}V{top + 46}', '#5b4c42', 2, 'opacity=".5"') + poly([(x(0), top - 4), (x(reach), top), (x(reach - 2), top + 8), (x(0), top + 13)], grass)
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
    'AS': ('St Andrews|Old Course', 'Scotland', ('gold', 'links', lambda r, k: rect(0, 112, PW, 40, '#a39a4e') + ''.join(rect(6 + i * 19, 118 - h, 17, h + 8, c) for i, (h, c) in enumerate(((26, '#8d8175'), (34, '#a19485'), (22, '#7e7369'), (30, '#968a7b'), (42, '#85796e')))) + castle(140, 126, 62, 44, '#9b8d7c') + G(r, k, gx=126, gy=158, sand=False) + rect(0, 206, PW, 13, '#3f86a0') + bridge(78, 219, 70) + rect(0, 219, PW, 40, '#7fa152'))),
    'KS': ('Royal|County Down', 'Northern Ireland', ('day', 'links', lambda r, k: peaks(r, 124, 76, '#5d7189', None, 3) + rect(56, 101, 34, 20, '#a0553f') + poly([(68, 101), (73, 78), (78, 101)], '#7d3e30') + poly([(56, 101), (62, 92), (90, 92), (90, 101)], '#5a3a34') + hills(r, 130, 14, '#8f9a4e') + G(r, k) + bushes(r, 214, 250, GORSE, 34))),
    'QS': ('Royal|Dornoch', 'Scotland', ('day', 'links', lambda r, k: hills(r, 112, 30, '#7f8fa5') + sea(110, '#3a86a5') + f'<path fill="#f0dfae" d="M0 150Q60 116 186 122V150Z"/>' + G(r, k, gx=100, gy=162) + bushes(r, 150, 200, GORSE, 20, 7, 150, 190) + bushes(r, 190, 250, GORSE, 20, 7, -4, 34))),
    'JS': ('Muirfield', 'Scotland', ('grey', 'links', lambda r, k: hills(r, 112, 14, '#74888f') + sea(108, '#5c8795') + house(60, 141, 84, 40, '#b3a48e', '#5a5452') + G(r, k, sand=False) + ''.join(bunker(x, y, 13, 6) for x, y in ((62, 172), (160, 176), (40, 206), (128, 214), (72, 234))))),
    '10S': ('Royal|Portrush', 'Northern Ireland', ('dusk', 'links', lambda r, k: sea(108, '#44648c') + cliff('l', 112, '#6f6358', '#7f9450', 86) + ruin(42, 112, 66, 42) + birds(120, 60) + G(r, k, gx=126, gy=172, y=152))),
    '9S': ('Turnberry|Ailsa', 'Scotland', ('gold', 'links', lambda r, k: sea(112, '#4a8ba0') + f'<path fill="#6f7f8e" d="M96 114Q112 76 128 78T162 114Z"/>' + cliff('l', 126, '#7b6a5b', '#7fa152', 76) + lighthouse(42, 126, 74) + rect(50, 113, 20, 13, '#fdfaf0') + G(r, k, gx=128, gy=176, y=158))),
    '8S': ('Ballybunion', 'Ireland', ('teal', 'links', lambda r, k: sea(106, '#2d7c90') + hills(r, 132, 40, '#8f9a4e', 5) + hills(r, 146, 26, '#a8a559', 4) + G(r, k) + line(''.join(f'M{x} {y}q2 -8 5 -11M{x} {y}q-1 -8 -4 -10' for x, y in ((12, 220), (28, 240), (160, 226), (172, 244), (20, 190), (174, 200))), '#d9d189', 2))),
    '7S': ('North|Berwick', 'Scotland', ('day', 'links', lambda r, k: sea(108, '#3b83a3') + f'<path fill="#b9b0a4" d="M104 112L112 88Q132 74 146 90L152 112Z"/>' + f'<path fill="#fff" opacity=".6" d="M112 88Q132 74 146 90L138 94L122 90Z"/>' + birds(66, 66) + G(r, k, gx=114, gy=160, sand=False) + rect(-2, 190, 190, 17, '#a08f79') + line(''.join(f'M{x} 190v8M{x + 8} 198v9' for x in range(4, 190, 16)) + 'M0 198H186', '#77685a', 1.3) + rect(0, 207, PW, 50, '#7fa152'))),
    '6S': ('Carnoustie', 'Scotland', ('grey', 'links', lambda r, k: hills(r, 130, 10, '#8a946a') + house(98, 136, 140, 56, '#f2ede0', '#4f5a62') + G(r, k, gx=100, gy=158) + line('M-6 196C40 176 60 224 110 206S170 190 196 212', '#6c5f4e', 19) + line('M-6 196C40 176 60 224 110 206S170 190 196 212', '#3f7a90', 12))),
    '5S': ('Lahinch', 'Ireland', ('pink', 'links', lambda r, k: sea(110, '#5b8ba0') + hills(r, 138, 34, '#8b9a50', 5) + castle(150, 112, 22, 30, '#8b8177', False) + G(r, k, gx=96, gy=162) + ''.join(f'<g transform="translate({x} {y}) scale({q})">' + ellipse(0, 0, 11, 6.5, '#fffdf4') + ellipse(11, -7, 4.5, 3.8, '#fffdf4') + line('M-7 4V13M-3 5V13M4 5V13M7 4V13', '#e7e0d0', 2.2) + line('M11 -10q-1 -6 -6 -7M13 -10q0 -6 -4 -8', '#6c5a48', 1.6) + '</g>' for x, y, q in ((36, 214, 1.3), (150, 222, 1))))),
    '4S': ('Cruden Bay', 'Scotland', ('teal', 'links', lambda r, k: sea(110, '#2f8095') + f'<path fill="#eddcae" d="M186 122Q90 118 40 150H186Z"/>' + cliff('l', 106, '#80705f', '#7f9450', 52) + ruin(24, 106, 38, 34) + hills(r, 156, 24, '#97a054', 4) + G(r, k, gy=172, y=154))),
    '3S': ('Royal Troon', 'Scotland', ('dusk', 'links', lambda r, k: peaks(r, 110, 44, '#51587d', None, 5) + sea(108, '#546d97') + hills(r, 146, 18, '#8a8f4c') + ground(r, k, gx=98, gy=172, shape='') + f'<path fill="#b5cf72" d="M62 176Q98 152 136 176L128 186H70Z"/>' + ''.join(bunker(x, y, 13, 7) for x, y in ((52, 184), (76, 198), (112, 200), (146, 184))) + flag(98, 168) + bushes(r, 222, 252, GORSE, 18))),
    '2S': ('Old Head', 'Ireland', ('day', 'links', lambda r, k: sea(100, '#24789c') + poly([(48, 118), (150, 112), (186, 118), (186, 150), (60, 160), (54, 140)], '#746557') + poly([(48, 116), (150, 108), (186, 114), (186, 126), (50, 124)], '#6d9a50') + lighthouse(128, 113, 62, '#2b3238') + cliff('l', 176, '#746557', '#7fa152', 120) + flag(74, 178) + ellipse(68, 178, 30, 5, '#b5cf72') + flag(74, 178) + birds(134, 178))),
    # Hearts: the United States.
    'AH': ('Augusta|National', 'Georgia', ('day', 'park', lambda r, k: trees(r, tall, 140, 7, 92) + bushes(r, 132, 144, AZALEA, 40, 7) + G(r, k, gx=106, gy=160) + f'<path fill="#2f7291" d="M-4 200Q60 186 190 200V228H-4Z"/>' + bridge(120, 214, 78, '#c9bda6') + rect(0, 226, PW, 30, '#2f7a48') + bushes(r, 226, 252, AZALEA, 44, 8))),
    'KH': ('Pine Valley', 'New Jersey', ('teal', 'pine', lambda r, k: trees(r, pine, 142, 10, 70) + rect(0, 138, PW, 120, '#e3cc92') + bushes(r, 142, 250, ['#4c7044', '#6d8a4c', '#a68b52'], 44, 5) + blob([(60, 164), (112, 148), (162, 164), (140, 180), (84, 180)], '#589a53') + ellipse(112, 164, 36, 10, '#98cc6c') + flag(116, 164) + blob([(20, 226), (70, 208), (130, 218), (120, 244), (50, 250)], '#589a53'))),
    'QH': ('Cypress|Point', 'California', ('gold', 'links', lambda r, k: sea(106, '#2f8196') + cliff('r', 150, '#a08b72', '#7fa152', 110) + ellipse(134, 154, 36, 5, '#b5cf72') + flag(124, 154) + cypress(40, 196, 92) + poly([(0, 192), (56, 188), (84, 206), (70, 226), (92, 254), (0, 254)], '#a08b72') + poly([(0, 188), (56, 184), (84, 202), (60, 206), (0, 204)], '#7fa152') + line('M92 240q10 -10 22 -2M112 214q8 -8 18 -2', '#fff', 3))),
    'JH': ('Pebble Beach', 'California', ('day', 'park', lambda r, k: hills(r, 108, 26, '#6e8ba0') + sea(106, '#2a7ba0') + f'<path fill="#8d7b69" d="M186 128L112 136Q92 150 104 170Q80 186 92 206Q66 226 70 254H186Z"/><path fill="#4c9c57" d="M186 122L116 130Q98 144 112 164Q90 180 102 200Q78 220 84 254H186Z"/>' + ellipse(142, 140, 27, 7, '#8bc96a') + flag(142, 140) + bunker(134, 158, 13, 5) + bunker(166, 154, 10, 5) + cypress(150, 214, 50) + line('M72 182q-8 8 -18 2M78 214q-10 8 -20 2M92 158q-8 6 -16 2', '#fff', 3))),
    '10H': ('Shinnecock|Hills', 'New York', ('gold', 'links', lambda r, k: hills(r, 132, 26, '#b09a55') + house(98, 116, 90, 40, '#a58a68', '#5e4a3c') + G(r, k, gx=80, gy=166) + line(''.join(f'M{x} {y}q3 -12 8 -16M{x} {y}q0 -12 -4 -16' for x, y in ((10, 250), (30, 238), (150, 246), (170, 232), (132, 254), (54, 254))), '#e3cb82', 2.4))),
    '9H': ('Merion|East', 'Pennsylvania', ('teal', 'park', lambda r, k: trees(r, oak, 140, 6, 66) + ground(r, k, gx=100, gy=156, shape='') + poly([(0, 182), (50, 176), (120, 182), (186, 174), (186, 224), (0, 224)], '#8f8371') + line('M20 186L34 210L26 222M70 182L62 204L78 222M120 186L132 206L124 222M160 182L152 214', '#665b4e', 3) + rect(0, 222, PW, 40, '#4c9c57') + line('M104 156V122', '#fff', 2) + ellipse(104, 118, 5, 8, '#c43b33') + line('M100 116H108M100 121H108', '#f3c9a0', 1.2) + bunker(52, 160, 14, 5) + bunker(150, 158, 14, 5))),
    '8H': ('Oakmont', 'Pennsylvania', ('day', 'park', lambda r, k: trees(r, oak, 134, 5, 40) + house(56, 134, 82, 38, '#f2ecdc', '#3f6b52') + G(r, k, gx=126, gy=156, sand=False) + blob([(16, 196), (92, 184), (174, 200), (166, 240), (90, 248), (20, 240)], '#f3e2b3') + ''.join(blob([(28 + i * 22, 200 - i % 2 * 3), (38 + i * 22, 198), (40 + i * 22, 236), (30 + i * 22, 238)], '#4c9c57') for i in range(6)))),
    '7H': ('National|Golf Links', 'New York', ('pink', 'links', lambda r, k: sea(110, '#5f93a5') + hills(r, 138, 24, '#99a056', 5) + windmill(48, 134, 76) + G(r, k, gx=124, gy=160))),
    '6H': ('Sand Hills', 'Nebraska', ('dusk', 'sand', lambda r, k: hills(r, 122, 26, '#a98d63', 6) + hills(r, 140, 28, '#c2a368', 5) + G(r, k, sand=False) + blob([(24, 170), (52, 160), (66, 176), (44, 190), (20, 186)], '#f6e7bd') + blob([(140, 178), (172, 168), (184, 190), (158, 198)], '#f6e7bd') + line(''.join(f'M{x} {y}q3 -9 7 -11M{x} {y}q-1 -9 -5 -11' for x, y in ((14, 214), (30, 240), (160, 236), (174, 216), (146, 250))), '#7e6a3c', 2.2))),
    '5H': ('Pinehurst|No. 2', 'North Carolina', ('gold', 'sand', lambda r, k: trees(r, tall, 146, 8, 100) + ground(r, k, gx=100, gy=172, shape='') + f'<path fill="#78a453" d="M36 188Q100 140 166 188Z"/><path fill="#b4d275" d="M58 174Q100 150 144 174Q100 184 58 174Z"/>' + flag(102, 164) + bushes(r, 200, 250, ['#8a7a3c', '#a08a48', '#6e7a40'], 26, 6) + bunker(40, 200, 18, 7) + bunker(150, 204, 18, 7))),
    '4H': ('Pacific|Dunes', 'Oregon', ('dusk', 'links', lambda r, k: sea(100, '#4f6f97') + cliff('r', 132, '#c0a27c', '#7fa152', 116) + ellipse(126, 136, 34, 5, '#b5cf72') + flag(116, 136) + bunker(150, 152, 18, 7) + poly([(0, 206), (70, 198), (186, 214), (186, 254), (0, 254)], '#a39a4e') + bushes(r, 206, 252, GORSE, 40, 7))),
    '3H': ('TPC|Sawgrass', 'Florida', ('day', 'tropic', lambda r, k: trees(r, oak, 118, 6, 48, c='#2b6d4b') + rect(0, 112, PW, 12, '#43a860') + sea(122, '#2d7fa0') + ellipse(96, 178, 48, 17, '#7c6142') + ellipse(96, 173, 48, 16, '#43a860') + ellipse(96, 172, 38, 11, '#97d670') + bunker(84, 183, 9, 3) + flag(104, 171, 36) + line('M58 184L6 232', '#43a860', 9) + line('M50 210h20M120 212h26M96 228h22', '#fff', 1.6, 'opacity=".5"'))),
    '2H': ('Bethpage|Black', 'New York', ('grey', 'park', lambda r, k: trees(r, oak, 132, 7, 52) + G(r, k, gx=112, gy=152, sand=False) + ''.join(blob(p, '#f3e2b3', 'stroke="#c9a95e" stroke-width="2.5"') for p in ([(50, 168), (80, 162), (104, 170), (92, 184), (58, 184)], [(116, 178), (150, 168), (178, 182), (150, 196)], [(14, 200), (48, 194), (64, 212), (30, 222)])) + rect(118, 206, 4, 40, '#6b4d35') + rect(158, 206, 4, 40, '#6b4d35') + rect(108, 200, 64, 26, '#f7f1df', 'stroke="#22402f" stroke-width="2.5" rx="2"') + line('M116 208H164M116 213.500H164M124 219H156', '#22402f', 2))),
    # Clubs: England, Wales and the rest of Europe.
    'AC': ('Sunningdale|Old Course', 'England', ('gold', 'heath', lambda r, k: trees(r, pine, 140, 6, 58) + house(52, 138, 60, 32, '#f4ead4', '#8c4b38') + G(r, k, gx=104, gy=162) + oak(156, 160, 96) + bushes(r, 206, 250, HEATHER, 46, 7))),
    'KC': ('Royal|Birkdale', 'England', ('day', 'links', lambda r, k: hills(r, 134, 24, '#8f9a4e') + rect(48, 100, 92, 32, '#fdfbf4') + rect(74, 86, 44, 16, '#fdfbf4') + rect(92, 74, 8, 14, '#fdfbf4') + line('M50 110H138M50 121H138M76 94H116', '#4e7283', 4) + hills(r, 156, 26, '#a39a4e', 3) + G(r, k, gy=170, y=158))),
    'QC': ('Royal|St George\'s', 'England', ('teal', 'links', lambda r, k: sea(112, '#4c8c9c') + hills(r, 142, 26, '#99a056', 5) + rect(28, 122, 40, 20, '#f3ead5') + poly([(18, 124), (34, 98), (62, 98), (78, 124)], '#b18a4a') + line('M34 102V120M44 100V121M54 102V121', '#8c6a34', 1.5) + rect(44, 130, 8, 12, '#5d4636') + G(r, k, gx=118, gy=166))),
    'JC': ('Morfontaine', 'France', ('pink', 'heath', lambda r, k: trees(r, tall, 142, 9, 104, c='#36634a') + G(r, k, gx=96, gy=162) + ''.join(ellipse(x, y, a, a * .6, '#a7a096') + ellipse(x - 2, y - 2, a * .6, a * .3, '#c3bdb2') for x, y, a in ((22, 196, 14), (36, 204, 9), (166, 200, 13))) + bushes(r, 214, 252, HEATHER, 38, 7))),
    '10C': ('Swinley|Forest', 'England', ('teal', 'heath', lambda r, k: trees(r, pine, 140, 11, 84, c='#23503d') + bushes(r, 134, 146, ['#c04f8a', '#d873a4', '#8f3a74'], 34, 7) + G(r, k, gx=100, gy=164) + bushes(r, 212, 252, HEATHER, 40, 7))),
    '9C': ('Royal Lytham|and St Annes', 'England', ('grey', 'links', lambda r, k: house(100, 134, 128, 58, '#a85c45', '#4d4644') + ellipse(100, 88, 6, 6, '#fff8e6', 'stroke="#3a3331" stroke-width="1.5"') + line('M100 88V84M100 88H103', '#3a3331', 1.3) + G(r, k, gx=100, gy=156, sand=False) + ''.join(bunker(x, y, 13, 6) for x, y in ((50, 162), (152, 162), (72, 180), (124, 182), (34, 200), (96, 208), (156, 210), (62, 234), (130, 238))))),
    '8C': ('Valderrama', 'Spain', ('gold', 'park', lambda r, k: peaks(r, 126, 40, '#b48a72', None, 4) + house(46, 138, 66, 34, '#fffaf0', '#c0673f') + G(r, k, gx=106, gy=160) + ''.join(line(f'M{x} {y}C{x - 6} {y - 20} {x + 10} {y - 30} {x + 2} {y - 48}M{x + 3} {y - 28}L{x + 20} {y - 48}', '#8d4f33', 5) + ''.join(ellipse(x + a, y - b, 19, 11, '#4e6f45') for a, b in ((-12, 50), (10, 58), (24, 48))) for x, y in ((154, 172), (22, 226))))),
    '7C': ('Royal|Porthcawl', 'Wales', ('dusk', 'links', lambda r, k: sea(100, '#4b6b98', 160) + ''.join(poly([(x, y), (x, y - q), (x + q * .7, y)], '#fff6e2') + poly([(x - 2, y), (x - 2, y - q * .8), (x - q * .4, y)], '#f3cf9f') + poly([(x - q * .5, y + 2), (x + q * .8, y + 2), (x + q * .5, y + 7), (x - q * .3, y + 7)], '#7a3c37') for x, y, q in ((64, 118, 28), (130, 110, 18))) + G(r, k, gx=100, gy=166, y=146) + bushes(r, 220, 252, GORSE, 24))),
    '6C': ('Royal|Liverpool', 'England', ('pink', 'links', lambda r, k: hills(r, 112, 24, '#8a7f9c') + sea(110, '#7a9cae', 136) + rect(0, 122, PW, 14, '#e8d3a3') + G(r, k, y=138, gy=160, sand=False) + bunker(60, 172, 14, 7) + bunker(158, 176, 14, 7) + line('M-4 206L190 194', '#647c3b', 9) + line('M-4 203L190 191', '#a0bd62', 3))),
    '5C': ('Woodhall Spa|Hotchkin', 'England', ('day', 'heath', lambda r, k: ''.join(line(f'M{x} 146V{h}', '#f7f4ec', 4) + line(f'M{x - 2} {h + 24}h4M{x - 2} {h + 44}h3', '#6d6a66', 1.3) + ellipse(x, h + 4, 17, 21, '#7faa57') + ellipse(x + 8, h + 14, 12, 14, '#93b963') for x, h in ((14, 82), (44, 92), (146, 86), (176, 78))) + G(r, k, gx=98, gy=160, sand=False) + ''.join(blob([(x, y), (x + 26, y - 6), (x + 50, y + 2), (x + 44, y + 26), (x + 8, y + 26)], '#8a6a4c') + blob([(x + 6, y + 14), (x + 26, y + 10), (x + 46, y + 16), (x + 40, y + 26), (x + 10, y + 26)], '#f3e2b3') for x, y in ((26, 178), (118, 184))) + bushes(r, 224, 252, HEATHER, 32, 7))),
    '4C': ('Ganton', 'England', ('gold', 'links', lambda r, k: hills(r, 126, 26, '#8f9d62') + windmill(146, 128, 52) + G(r, k, gx=88, gy=160, sand=False) + bunker(36, 176, 22, 10) + bunker(140, 184, 28, 12) + bunker(70, 214, 26, 10) + bushes(r, 144, 154, GORSE, 20, 6) + bushes(r, 228, 252, GORSE, 28, 8))),
    '3C': ('Wentworth|West', 'England', ('day', 'park', lambda r, k: trees(r, oak, 138, 5, 66) + castle(92, 136, 92, 46, '#f1ead9') + G(r, k, gx=104, gy=162) + bushes(r, 226, 252, ['#a34a86', '#c66fa5', '#3b6b43'], 32, 8) + oak(8, 220, 88))),
    '2C': ('Royal Hague', 'Netherlands', ('teal', 'links', lambda r, k: hills(r, 136, 38, '#93a05a', 5) + windmill(140, 116, 58) + trees(r, pine, 142, 4, 46, 0, 80) + G(r, k, gx=100, gy=164) + ''.join(line(f'M{x} {y}v8', '#3f7a44', 1.6) + ellipse(x, y, 3.4, 4.4, c) for x, y, c in ((6 + i * 12, 234 + i % 3 * 6, ('#e4572e', '#f5c13d', '#d6336c')[i % 3]) for i in range(16))))),
    # Diamonds: the rest of the world.
    'AD': ('Royal|Melbourne', 'Australia', ('gold', 'sand', lambda r, k: trees(r, gum, 142, 6, 78) + ground(r, 'park', gx=108, gy=160) + ''.join(blob(p, '#f6e6ba', 'stroke="#b9924f" stroke-width="2"') for p in ([(30, 168), (58, 160), (72, 172), (64, 188), (36, 186)], [(132, 176), (166, 164), (184, 180), (160, 196)], [(66, 194), (100, 186), (120, 200), (92, 214)])) + flag(112, 160))),
    'KD': ('Tara Iti', 'New Zealand', ('teal', 'sand', lambda r, k: sea(100, '#2a8c9c') + f'<path fill="#567a78" d="M118 102Q128 80 142 84T172 102Z"/><path fill="#567a78" d="M20 102Q30 90 46 102Z"/>' + hills(r, 142, 22, '#e2cd97', 6) + G(r, k, sand=False) + line(''.join(f'M{x} {y}q3 -10 8 -13M{x} {y}q-1 -10 -5 -13M{x} {y}v-13' for x, y in ((18, 178), (34, 214), (162, 188), (172, 222), (14, 244), (150, 246))), '#8a9148', 2.2))),
    'QD': ('Kingston|Heath', 'Australia', ('day', 'sand', lambda r, k: trees(r, gum, 144, 5, 92) + bushes(r, 136, 148, ['#5f7f5a', '#7b8f58'], 24, 8) + ground(r, 'pine', gx=100, gy=162) + ''.join(blob([(x, y), (x + 16, y - 6), (x + 32, y), (x + 26, y + 14), (x + 6, y + 13)], '#f6e6ba', 'stroke="#b9924f" stroke-width="2"') for x, y in ((38, 170), (62, 186), (124, 176), (142, 196), (30, 206))) + flag(104, 162))),
    'JD': ('Cape Wickham', 'Australia', ('dusk', 'links', lambda r, k: sea(110, '#3f6d97') + cliff('r', 120, '#80705f', '#8f9a4e', 92) + lighthouse(142, 120, 100) + G(r, k, gx=70, gy=178, y=160))),
    '10D': ('Cabot Cliffs', 'Canada', ('pink', 'links', lambda r, k: sea(100, '#3f7f9c') + cliff('r', 128, '#c2ab8a', '#7fa152', 96) + ellipse(140, 131, 30, 4.500, '#b5cf72') + flag(128, 131) + cliff('l', 188, '#c2ab8a', '#7fa152', 84) + line('M84 220q10 -8 20 0M92 238q8 -8 18 0', '#fff', 3) + birds(50, 70))),
    '9D': ('Hirono', 'Japan', ('pink', 'pine', lambda r, k: hills(r, 126, 30, '#9b8ba0') + trees(r, pine, 142, 5, 48) + G(r, k, gx=112, gy=158) + f'<path fill="#3b7f8f" d="M-4 206Q80 188 190 208V254H-4Z"/>' + line('M24 222C34 196 14 186 34 158', '#6b4632', 5) + ''.join(ellipse(x, y, w, 8, '#2a5b43') for x, y, w in ((20, 186, 24), (46, 170, 24), (32, 152, 20))) + ellipse(120, 226, 14, 4, '#589a53') + ellipse(150, 238, 10, 3, '#589a53'))),
    '8D': ('Barnbougle|Dunes', 'Australia', ('day', 'links', lambda r, k: hills(r, 104, 18, '#7b93a8') + sea(102, '#2f86a0') + poly([(-4, 156), (30, 118), (64, 142), (100, 110), (140, 144), (168, 118), (192, 150)], '#e0ca92') + bushes(r, 128, 154, ['#8f9a4e', '#a5a75c'], 30, 7) + G(r, k, gx=96, gy=168, y=152) + bunker(100, 206, 30, 11))),
    '7D': ('Cape|Kidnappers', 'New Zealand', ('gold', 'links', lambda r, k: sea(92, '#2c86a3') + ''.join(poly([(x, 254), (x + 8, y + 8), (x + 34, y), (x + 40, y + 10), (x + 48, 254)], '#d9c4a0') + poly([(x + 6, y + 14), (x + 8, y + 8), (x + 34, y), (x + 40, y + 10), (x + 42, y + 24), (x + 24, y + 14)], '#7fa152') for x, y in ((136, 118), (72, 132), (4, 150))) + ellipse(96, 140, 13, 4, '#b5cf72') + flag(96, 140) + poly([(0, 214), (186, 200), (186, 254), (0, 254)], '#7fa152') + bunker(130, 224, 18, 7))),
    '6D': ('Banff Springs', 'Canada', ('day', 'pine', lambda r, k: peaks(r, 130, 104, '#7b8fa3', '#fff', 3) + trees(r, pine, 136, 14, 34) + castle(56, 136, 58, 46, '#b59b7c') + poly([(26, 94), (36, 78), (46, 94)], '#4c6b5e') + G(r, k, gx=120, gy=160) + line('M-6 232C40 212 80 246 120 226S180 220 196 214', '#3d93ad', 20) + line('M10 228q10 -4 20 0M90 236q12 -2 20 -8', '#fff', 1.6))),
    '5D': ('Casa de Campo|Teeth of the Dog', 'Dominican Republic', ('teal', 'tropic', lambda r, k: sea(104, '#1c93a8') + f'<path fill="#4b4a47" d="M186 146L96 150L88 160L104 168L80 178L96 192L66 204L84 222L60 254H186Z"/><path fill="#43a860" d="M186 140L108 145L112 166L98 180L108 194L84 206L98 224L82 254H186Z"/>' + ellipse(140, 152, 28, 7, '#97d670') + flag(136, 152) + bunker(132, 172, 14, 5) + palm(160, 200, 84) + palm(136, 232, 58) + line('M74 170q-10 6 -20 0M60 200q-10 6 -20 0', '#fff', 3))),
    '4D': ('Kawana|Fuji Course', 'Japan', ('pink', 'pine', lambda r, k: poly([(10, 116), (80, 44), (94, 42), (106, 44), (180, 116)], '#6b7fa6') + poly([(58, 66), (80, 44), (94, 42), (106, 44), (130, 66), (116, 62), (106, 74), (94, 62), (82, 76), (72, 62)], '#fff') + sea(110, '#4a86a6') + G(r, k, gx=106, gy=164, y=146) + trees(r, tall, 196, 2, 72, 0, 44) + trees(r, tall, 212, 1, 80, 150, 186))),
    '3D': ('Mid Ocean|Club', 'Bermuda', ('day', 'tropic', lambda r, k: sea(98, '#1fa3b5') + f'<path fill="#f3c9b8" d="M0 138Q70 112 186 130V150H0Z"/>' + house(150, 134, 48, 30, '#f2a7a0', '#fff', False) + G(r, k, gx=92, gy=164) + palm(26, 200, 76) + bushes(r, 226, 252, ['#e2608f', '#f08bb0', '#1f6e46'], 28, 7))),
    '2D': ('Yas Links', 'United Arab Emirates', ('dusk', 'sand', lambda r, k: ''.join(rect(x, 116 - h, w, h, '#5a5377') for x, w, h in ((10, 12, 34), (26, 9, 56), (40, 14, 28), (60, 8, 70), (74, 16, 40), (120, 10, 48), (134, 15, 30), (156, 8, 62), (168, 14, 36))) + poly([(60, 46), (64, 26), (68, 46)], '#5a5377') + sea(114, '#48628f') + G(r, k, gy=166, y=146) + palm(20, 206, 70) + palm(166, 214, 60))),
}
def courses(rank, s, four):
    title, place, spec = COURSES[rank + s]
    return frame(rank, s, four, course(title, spec), title, place)

# ---- Famous holes, from above, drawn by pencil_art.py. The green is near the top and the tee near the bottom.
# Each has: land; shapes drawn under, in the middle of and over the hole; water; fairway points and width;
# the green (x, y, rx, ry, turn); bunkers; the tee; the line of play; trees (x, y, w, h, count); a landmark to stand on it.
WATER, SAND = '#2a7da0', '#f5e5b8'
def ocean(points, rock='#8a7763'):
    """Sea with a rocky shore and a line of surf."""
    return blob(points, WATER, f'stroke="{rock}" stroke-width="13"') + blob(points, WATER, 'stroke="#eaf6f2" stroke-width="4"')
L_SEA = [(-30, -30), (60, -30), (54, 40), (70, 90), (50, 140), (64, 200), (46, 290), (-30, 290)]
R_SEA = [(PW - x, y) for x, y in L_SEA]
def crowd(points):
    r = Random(len(points))
    return ''.join(ellipse(round(x + r.uniform(-3, 3)), round(y + r.uniform(-3, 3)), 2.1, 2.1, r.choice(['#e4572e', '#fff', '#f5c13d', '#3f7fc1', '#d6336c', '#2c3440'])) for x, y in points)
AZ = lambda name, *box: bushes(Random(name), box[1], box[3], AZALEA, box[4], 6, box[0], box[2])
def road(d): return line(d, '#8b8f90', 9) + line(d, '#fff', 1, 'stroke-dasharray="5 5"')

HOLES = {
    # Hearts: par 3s in the United States.
    'AH': ('TPC Sawgrass', 17, 3, '', dict(land='park', water=[[(-30, 40), (90, 14), (216, 40), (216, 190), (100, 206), (-30, 190)]], mid=ellipse(98, 92, 45, 38, '#7c6142'), green=(98, 90, 33, 27, -8), bunkers=[(82, 122, 9, 4)], over=line('M57 100C40 120 36 160 20 206', '#57a85b', 9), tee=(110, 228), trees=[(0, 0, 186, 12, 22), (0, 210, 60, 40, 9)])),
    'KH': ('Cypress Point', 16, 3, '', dict(land='links', under=ocean([(-30, 60), (60, 70), (100, 104), (150, 110), (216, 150), (216, 210), (120, 214), (50, 196), (-30, 210)]), green=(76, 44, 28, 17, -12), bunkers=[(38, 50, 10, 7), (62, 70, 12, 5), (108, 62, 9, 6), (100, 28, 9, 5)], tee=(128, 234), trees=[(150, 20, 34, 60, 9), (0, 0, 186, 12, 14)])),
    'QH': ('Augusta National', 12, 3, 'Golden Bell', dict(land='park', under=AZ('gb', 0, 14, 186, 44, 46), water=[[(-30, 122), (40, 112), (110, 124), (216, 104), (216, 136), (110, 156), (40, 142), (-30, 152)]], green=(92, 82, 48, 13, -9), bunkers=[(92, 104, 13, 5), (62, 62, 14, 5), (118, 58, 14, 5)], over=line('M20 104L18 158', '#c9bda6', 9) + line('M20 104L18 158', '#fff', 1.5), tee=(104, 224), trees=[(0, 0, 186, 14, 26), (0, 180, 34, 70, 12), (156, 170, 30, 80, 12)])),
    'JH': ('Pebble Beach', 7, 3, '', dict(land='links', under=ocean([(-30, -30), (216, -30), (216, 290), (150, 290), (158, 200), (142, 140), (150, 70), (100, 26), (44, 60), (36, 120), (20, 180), (-30, 200)]), green=(98, 80, 16, 25, 10), bunkers=[(72, 66, 7, 11), (76, 102, 9, 7), (100, 116, 12, 6), (124, 94, 7, 10), (112, 50, 11, 5)], tee=(92, 222))),
    '10H': ('Merion East', 17, 3, '', dict(land='park', under=poly([(-40, 106), (60, 96), (120, 106), (226, 92), (226, 166), (110, 180), (50, 170), (-40, 184)], '#8f8371') + line('M20 110L34 138L24 168M76 104L66 134L84 166M130 110L142 136L130 164M166 104L160 156', '#665b4e', 3), green=(92, 58, 30, 22, 0), bunkers=[(52, 58, 8, 14), (62, 88, 13, 6), (124, 84, 12, 7), (134, 50, 8, 12)], tee=(84, 224), trees=[(0, 0, 186, 16, 24), (150, 190, 36, 60, 9)])),
    '9H': ('Riviera', 6, 3, '', dict(land='park', green=(94, 78, 42, 33, 0), bunkers=[(94, 76, 8, 6), (52, 116, 14, 9), (130, 112, 16, 7), (146, 60, 8, 14)], tee=(92, 226), fairway=[[(94, 150), (94, 120), 40]], trees=[(0, 0, 186, 18, 22), (0, 30, 24, 200, 18), (164, 30, 22, 210, 18)])),
    '8H': ('Kiawah Island|Ocean Course', 17, 3, '', dict(land='sand', water=[[(70, 70), (110, 60), (216, 60), (216, 216), (120, 206), (84, 160)]], green=(66, 72, 17, 34, 22), bunkers=[(34, 76, 9, 22), (40, 118, 9, 12), (72, 28, 14, 6)], tee=(76, 228), line=[(84, 150)])),
    '7H': ('Whistling Straits', 17, 3, 'Pinched Nerve', dict(land='dune', under=ocean(L_SEA, '#a49a80'), green=(92, 66, 17, 30, -12), bunkers=[(72, 108, 9, 6), (68, 84, 6, 7), (122, 60, 10, 7), (130, 88, 9, 7), (116, 108, 8, 5), (110, 28, 10, 5), (146, 130, 9, 6), (118, 150, 10, 6), (154, 180, 10, 6)], tee=(112, 228), line=[(108, 150)])),
    '6H': ('TPC Scottsdale', 16, 3, '', dict(land='desert', under=f'<path fill="none" stroke="#3d4b57" stroke-width="30" d="M30 246V92Q30 28 94 28T158 92V246"/><path fill="none" stroke="#6b7a85" stroke-width="20" d="M30 246V92Q30 28 94 28T158 92V246"/>' + crowd([(30 + d, y) for y in range(96, 246, 6) for d in (-7, 0, 7)] + [(158 + d, y) for y in range(96, 246, 6) for d in (-7, 0, 7)] + [(94 + q * cos(a / 20 * pi), 92 - q * sin(a / 20 * pi)) for a in range(21) for q in (57, 64, 71)]), fairway=[[(94, 210), (94, 100), 64]], green=(94, 92, 27, 22, 0), bunkers=[(62, 108, 7, 10), (128, 104, 7, 10), (74, 66, 9, 5), (114, 66, 9, 5)], tee=(94, 222))),
    '5H': ('Fishers Island', 5, 3, 'Biarritz', dict(land='links', under=ocean(L_SEA), green=(110, 70, 20, 44, 0), over=rect(91, 64, 38, 14, '#7ea657'), bunkers=[(82, 60, 5, 26), (138, 72, 6, 30)], tee=(98, 228), line=[(92, 160)])),
    '4H': ('Coeur d\'Alene', 14, 3, '', dict(land='pine', water=[[(-30, -30), (216, -30), (216, 180), (120, 196), (50, 184), (-30, 200)]], mid=rect(52, 52, 92, 66, '#9b7f5d', 'rx="16"') + rect(56, 56, 84, 58, '#5ea35a', 'rx="13"'), collar=False, green=(98, 84, 28, 19, 0), bunkers=[(64, 74, 5, 8), (124, 102, 11, 5)], over=f'<path fill="#fff" d="M30 138l9 -10l9 10v16h-18Z"/>' + line('M32 160q8 5 16 0', '#fff', 1.6) + ''.join(ellipse(x, y, 3, 3, c) for x, y, c in ((60, 62, '#d8323c'), (136, 62, '#d8323c'), (60, 110, '#d8323c'), (136, 110, '#d8323c'))), tee=(108, 224), trees=[(0, 200, 74, 50, 15), (140, 196, 46, 54, 12)])),
    '3H': ('Mauna Kea', 3, 3, '', dict(land='rock', under=ocean([(-30, 96), (40, 110), (90, 104), (150, 118), (216, 108), (216, 200), (150, 206), (80, 190), (-30, 206)], '#2d2b2b'), green=(96, 58, 42, 20, 6), bunkers=[(44, 70, 10, 7), (72, 88, 12, 5), (124, 90, 12, 5), (150, 64, 9, 8), (70, 30, 12, 5)], tee=(92, 232), trees=[(0, 0, 186, 14, 18)])),
    '2H': ('Pine Valley', 10, 3, '', dict(land='sand', under=bushes(Random('pv'), 20, 240, ['#4c7044', '#6d8a4c', '#a68b52'], 60, 6), green=(94, 76, 30, 24, 0), bunkers=[(84, 112, 8, 8), (50, 72, 9, 18), (138, 78, 9, 18), (92, 38, 24, 6)], over=ellipse(84, 112, 4, 4, '#a9884c'), tee=(98, 224), trees=[(0, 0, 186, 14, 24), (0, 30, 16, 210, 18), (170, 30, 16, 210, 18)])),
    # Diamonds: par 3s everywhere else.
    'AD': ('Royal Troon', 8, 3, 'Postage Stamp', dict(land='links', green=(96, 72, 11, 27, 0), bunkers=[(74, 56, 7, 9), (74, 86, 7, 11), (96, 116, 11, 7), (118, 88, 7, 9), (118, 62, 7, 9)], tee=(88, 220), under=f'<path fill="#8c9450" d="M-40 10Q60 30 58 100T-40 160Z"/>')),
    'KD': ('Royal Portrush', 16, 3, 'Calamity Corner', dict(land='dune', under=blob([(120, 60), (230, 40), (240, 200), (130, 190), (92, 140)], '#5f6b3a') + blob([(138, 84), (236, 70), (236, 180), (142, 172), (114, 138)], '#454f2b'), fairway=[[(60, 130), (74, 90), 28]], green=(84, 56, 24, 18, -10), tee=(112, 228))),
    'QD': ('North Berwick', 15, 3, 'Redan', dict(land='links', fairway=[[(120, 150), (118, 110), 32]], green=(92, 70, 42, 18, 32), bunkers=[(70, 100, 13, 9), (134, 76, 7, 8), (118, 52, 9, 5), (104, 138, 10, 5)], tee=(124, 222))),
    'JD': ('Turnberry Ailsa', 9, 3, '', dict(land='links', under=ocean([(-30, -30), (40, -30), (50, 60), (96, 104), (134, 128), (128, 180), (80, 196), (-30, 210)]), green=(108, 58, 24, 18, 0), bunkers=[(140, 72, 8, 7)], stand=lighthouse(158, 52, 54), tee=(66, 232))),
    '10D': ('Lahinch', 5, 3, 'Dell', dict(land='dune', green=(94, 72, 48, 11, 0), mid=blob([(26, 40), (94, 26), (166, 42), (150, 58), (94, 50), (36, 58)], '#6e7a3e') + blob([(26, 104), (94, 90), (166, 102), (150, 134), (94, 142), (36, 134)], '#6e7a3e') + blob([(44, 110), (94, 100), (146, 110), (94, 122)], '#a9b166'), over=ellipse(94, 112, 4, 3.500, '#fff'), tee=(96, 220))),
    '9D': ('Cabot Cliffs', 16, 3, '', dict(land='links', under=ocean([(-30, -30), (100, -30), (70, 24), (40, 60), (60, 104), (116, 112), (140, 140), (110, 190), (40, 200), (-30, 220)], '#c2ab8a'), green=(100, 68, 33, 15, -24), bunkers=[(136, 72, 10, 7), (124, 92, 11, 5), (144, 48, 9, 6), (84, 92, 9, 4)], tee=(142, 226))),
    '8D': ('Banff Springs', 4, 3, 'Devil\'s Cauldron', dict(land='pine', under=''.join(poly([(x - 40, 34), (x, y), (x + 40, 34)], '#8f9fae') + poly([(x - 14, y + 11), (x, y), (x + 14, y + 11), (x, y + 17)], '#fff') for x, y in ((30, -8), (100, -2), (164, -10))), water=[[(30, 122), (90, 112), (156, 124), (164, 166), (100, 184), (36, 170)]], green=(96, 76, 28, 20, 0), bunkers=[(60, 72, 8, 9), (72, 100, 10, 5), (118, 100, 10, 5), (134, 74, 8, 9), (96, 48, 12, 5)], tee=(94, 230), trees=[(0, 30, 40, 80, 18), (150, 30, 36, 80, 16), (0, 184, 64, 66, 14), (128, 190, 58, 60, 12)])),
    '7D': ('Casa de Campo|Teeth of the Dog', 7, 3, '', dict(land='rock', under=ocean([(PW - x, y) for x, y in [(-30, -30), (40, -30), (50, 40), (84, 90), (104, 140), (70, 190), (60, 290), (-30, 290)]], '#3c3a38'), green=(82, 60, 28, 19, 0), bunkers=[(46, 66, 9, 12), (66, 92, 20, 6), (108, 86, 10, 5), (84, 30, 22, 5)], tee=(90, 230), line=[(94, 150)], trees=[(0, 0, 24, 240, 20)])),
    '6D': ('Barnbougle Dunes', 7, 3, '', dict(land='dune', under=ocean([(-30, -30), (216, -30), (216, 12), (100, 22), (-30, 14)], '#e0ca92') + blob([(130, 60), (230, 44), (236, 160), (140, 150)], '#6e7a3e'), green=(96, 86, 16, 13, 0), bunkers=[(66, 96, 13, 15), (120, 104, 9, 8), (92, 118, 9, 6), (122, 70, 8, 6)], tee=(88, 216))),
    '5D': ('Royal Melbourne|West', 5, 3, '', dict(land='rock', fairway=[[(94, 140), (94, 100), 40]], green=(94, 70, 34, 24, 0), bunkers=[(48, 72, 11, 18), (62, 108, 15, 9), (128, 108, 14, 10), (142, 68, 10, 16)], tee=(94, 226), trees=[(0, 0, 186, 16, 20), (0, 130, 26, 110, 11), (160, 130, 26, 110, 11)])),
    '4D': ('Vale do Lobo', 16, 3, '', dict(land='pine', under=blob([(-30, 60), (30, 70), (60, 110), (84, 150), (60, 200), (-30, 220)], '#e6a56c') + rect(-40, -30, 58, 320, '#f0dcae') + blob([(-60, -40), (4, -40), (8, 60), (0, 140), (8, 220), (2, 300), (-60, 300)], WATER) + blob([(74, 104), (150, 96), (156, 128), (118, 142), (80, 134)], '#cf7f49') + blob([(70, 156), (140, 150), (150, 184), (84, 192)], '#cf7f49'), green=(114, 62, 30, 20, 0), bunkers=[(74, 62, 8, 10), (138, 92, 11, 5), (150, 58, 7, 11)], tee=(106, 228), trees=[(90, 0, 96, 18, 14), (164, 90, 22, 140, 12)])),
    '3D': ('Tralee', 3, 3, '', dict(land='links', under=ocean([(216, 50), (150, 60), (112, 104), (60, 116), (40, 150), (70, 192), (140, 190), (216, 206)]), green=(106, 62, 24, 17, 0), bunkers=[(72, 64, 8, 8), (80, 86, 9, 5), (108, 34, 12, 5)], stand=castle(160, 48, 20, 36, '#b9aa92', False), tee=(76, 230))),
    '2D': ('Legend', 19, 3, 'The Extreme 19th', dict(land='desert', under=blob([(-30, 156), (50, 148), (120, 160), (216, 146), (216, 290), (-30, 290)], '#a8683f') + blob([(-30, 176), (60, 166), (120, 178), (216, 164), (216, 290), (-30, 290)], '#c58a5a') + line('M20 160V186M58 154V180M100 162V190M146 158V184', '#7c4628', 3), mid=f'<path fill="#5aa85c" d="M96 28C112 20 128 30 124 44C150 56 146 84 128 90C126 112 108 122 98 134C80 122 74 108 72 90C62 84 66 72 72 70C62 48 78 26 96 28Z"/>', collar=False, green=(100, 76, 17, 14, 0), bunkers=[(82, 54, 6, 5), (118, 58, 6, 5), (114, 100, 6, 5), (86, 98, 5, 6)], tee=(92, 222), over=line('M136 206L164 200M150 196V208', '#27343a', 2.500) + ellipse(150, 203, 8, 5, '#d8323c') + line('M158 203L172 207', '#d8323c', 3))),
    # Spades: par 4s.
    'AS': ('St Andrews|Old Course', 17, 4, 'Road Hole', dict(land='links', fairway=[[(94, 200), (60, 160), (66, 110), (100, 70), 36]], under=road('M230 6C150 40 140 70 150 110S178 170 230 190'), green=(110, 48, 34, 10, 24), bunkers=[(92, 64, 8, 7)], stand=house(142, 176, 60, 46, '#f3e6c8', '#a8604a'), tee=(130, 228), line=[(98, 150), (72, 112)])),
    'KS': ('Carnoustie', 18, 4, 'Home', dict(land='links', fairway=[[(96, 190), (90, 130), (94, 70), 34]], water=[], mid=line('M-40 80C40 66 60 90 96 82S160 70 230 92', WATER, 9) + line('M-40 214C40 190 60 170 130 176S150 140 230 124', WATER, 9), green=(94, 48, 28, 18, 0), bunkers=[(122, 126, 7, 6), (120, 144, 7, 6), (62, 60, 7, 6), (128, 58, 7, 6)], stand=house(100, 24, 92, 34, '#f7f1e2', '#8f9db0'), tee=(104, 230))),
    'QS': ('Merion East', 16, 4, 'Quarry', dict(land='park', fairway=[[(94, 200), (88, 150), 38]], under=poly([(-40, 86), (50, 78), (120, 86), (226, 74), (226, 128), (124, 142), (60, 130), (-40, 142)], '#8f8371') + line('M24 88L34 112L22 132M76 84L68 108L82 130M130 90L138 114L128 134', '#665b4e', 3), green=(96, 52, 28, 18, -8), bunkers=[(60, 60, 8, 8), (128, 66, 11, 6)], tee=(110, 234), trees=[(0, 0, 186, 14, 22), (0, 150, 40, 100, 14), (146, 140, 40, 100, 14)])),
    'JS': ('Pebble Beach', 8, 4, '', dict(land='links', under=ocean([(216, -30), (176, -30), (160, 40), (120, 84), (56, 104), (48, 132), (100, 144), (140, 170), (150, 220), (130, 290), (216, 290)]), fairway=[[(66, 200), (70, 164), 40]], green=(76, 58, 17, 14, 0), bunkers=[(46, 54, 8, 9), (104, 52, 8, 8), (60, 82, 11, 5), (90, 34, 11, 5), (98, 74, 7, 5)], tee=(76, 236))),
    '10S': ('Riviera', 10, 4, '', dict(land='park', fairway=[[(112, 200), (72, 160), (64, 110), (84, 82), 38]], green=(104, 58, 10, 26, 38), bunkers=[(82, 48, 13, 7), (122, 82, 12, 7), (130, 58, 7, 9), (100, 108, 10, 7), (98, 146, 12, 9)], tee=(126, 232), line=[(78, 150), (72, 108)], trees=[(0, 0, 186, 14, 20), (0, 60, 22, 180, 16), (156, 90, 30, 120, 14)])),
    '9S': ('Royal County Down', 9, 4, '', dict(land='links', under=''.join(poly([(x - 46, 26), (x, y), (x + 46, 26)], '#66788f') for x, y in ((30, -6), (150, -12), (94, -20))) + blob([(20, 150), (94, 138), (170, 152), (160, 178), (94, 168), (30, 178)], '#7d7a3c'), fairway=[[(94, 126), (94, 84), 42]], green=(94, 60, 26, 17, 0), bunkers=[(66, 90, 8, 6), (122, 96, 8, 6), (58, 64, 7, 6)], over=bushes(Random('g9'), 100, 240, GORSE, 26, 6, 0, 36) + bushes(Random('g8'), 100, 240, GORSE, 26, 6, 150, 186), tee=(94, 224))),
    '8S': ('Augusta National', 11, 4, 'White Dogwood', dict(land='park', fairway=[[(104, 200), (108, 150), (112, 90), 42]], water=[[(30, 40), (62, 34), (76, 56), (66, 84), (38, 86), (22, 64)]], green=(104, 56, 22, 17, 0), bunkers=[(112, 32, 11, 5)], over=line('M60 96C40 110 20 100 -40 124', WATER, 6), tee=(100, 234), trees=[(0, 0, 186, 12, 20), (0, 130, 60, 110, 24), (148, 50, 38, 190, 26)])),
    '7S': ('The Belfry|Brabazon', 10, 4, '', dict(land='park', fairway=[[(104, 206), (70, 170), (62, 130), 40]], water=[[(100, 34), (122, 60), (112, 110), (100, 150), (124, 196), (146, 180), (128, 140), (142, 90), (144, 44), (124, 24)]], green=(98, 60, 11, 30, -14), bunkers=[(66, 74, 7, 9)], tee=(118, 232), trees=[(150, 20, 36, 200, 24), (0, 0, 80, 20, 12), (0, 60, 26, 170, 16)])),
    '6S': ('Harbour Town', 18, 4, '', dict(land='park', under=ocean([(-30, -30), (52, -30), (48, 40), (74, 80), (44, 120), (40, 160), (72, 190), (56, 290), (-30, 290)], '#7f9a5a'), fairway=[[(98, 170), (80, 130), (100, 84), 40]], green=(98, 56, 20, 16, 0), bunkers=[(78, 82, 7, 12)], stand=lighthouse(148, 64, 62, '#d8323c'), tee=(118, 232), trees=[(146, 60, 40, 180, 24)])),
    '5S': ('Oakmont', 3, 4, '', dict(land='park', fairway=[[(100, 200), (104, 140), (100, 80), 38]], green=(100, 54, 28, 19, 0), bunkers=[(134, 150, 9, 7), (136, 174, 9, 7), (134, 128, 9, 7)], over=blob([(36, 102), (72, 98), (76, 190), (56, 200), (34, 188)], SAND, 'stroke="#a9884c" stroke-width="1.500"') + ''.join(line(f'M42 {y}H69', '#57a85b', 5) for y in range(112, 192, 11)), tee=(104, 230))),
    '4S': ('Le Golf National|Albatros', 18, 4, '', dict(land='links', fairway=[[(110, 196), (118, 150), (112, 106), 34]], water=[[(-30, 60), (30, 50), (64, 84), (120, 82), (136, 66), (126, 34), (160, 30), (170, 80), (130, 102), (80, 104), (90, 150), (74, 210), (40, 230), (-30, 220)]], green=(96, 48, 26, 18, 0), over=crowd([(x, y) for x in range(20, 170, 7) for y in (8, 14)]), tee=(120, 230), line=[(116, 150)])),
    '3S': ('Old Head', 4, 4, '', dict(land='links', under=ocean([(-30, -30), (50, -30), (58, 30), (84, 80), (112, 120), (104, 170), (70, 200), (60, 290), (-30, 290)], '#6a5b4e'), fairway=[[(130, 190), (142, 140), (122, 86), 32]], green=(92, 46, 20, 15, 0), stand=lighthouse(146, 62, 58, '#2b3238'), tee=(110, 230), line=[(134, 150), (124, 94)])),
    '2S': ('Pine Valley', 13, 4, '', dict(land='sand', under=bushes(Random('pv13'), 20, 250, ['#4c7044', '#6d8a4c', '#a68b52'], 64, 6), fairway=[[(120, 190), (130, 150), (124, 124), 38], [(118, 92), (86, 62), 34]], green=(68, 52, 26, 17, 18), bunkers=[(38, 78, 14, 9)], tee=(110, 234), line=[(130, 150), (112, 90)], trees=[(0, 0, 186, 12, 20), (166, 30, 20, 200, 18), (0, 110, 24, 140, 14)])),
    # Clubs: par 5s.
    'AC': ('Augusta National', 13, 5, 'Azalea', dict(land='park', under=AZ('az', 0, 20, 60, 200, 60) + AZ('az2', 30, 16, 150, 34, 30), fairway=[[(130, 210), (120, 170), (84, 130), (90, 84), 38]], over=line('M84 212C60 170 48 130 60 98S96 74 140 76', WATER, 6), green=(98, 50, 28, 16, 0), bunkers=[(82, 28, 9, 5), (108, 26, 10, 5), (132, 40, 8, 5)], tee=(136, 236), line=[(118, 166), (88, 122)], trees=[(150, 50, 36, 190, 24), (0, 0, 186, 10, 18), (0, 200, 60, 50, 12)])),
    'KC': ('Pebble Beach', 18, 5, '', dict(land='links', under=ocean([(-30, -30), (44, -30), (48, 30), (36, 70), (54, 120), (84, 160), (92, 200), (70, 290), (-30, 290)]), fairway=[[(120, 190), (104, 140), (82, 96), (76, 64), 36]], green=(78, 44, 20, 15, 0), bunkers=[(108, 54, 9, 8), (54, 84, 5, 26)], over=ellipse(116, 112, 9, 9, '#2d7048') + ellipse(112, 134, 8, 8, '#2d7048'), tee=(120, 232), line=[(114, 150), (86, 96)], trees=[(150, 60, 36, 170, 16)])),
    'QC': ('Pine Valley', 7, 5, '', dict(land='sand', under=bushes(Random('pv7'), 10, 250, ['#4c7044', '#6d8a4c', '#a68b52'], 50, 6), fairway=[[(94, 200), (92, 172), 40], [(94, 110), (98, 84), 40]], bunkers=[(70, 140, 13, 7), (96, 132, 12, 7), (120, 146, 14, 7), (92, 150, 10, 5), (66, 58, 9, 10), (130, 58, 9, 10), (96, 66, 18, 4)], green=(96, 42, 24, 14, 0), tee=(94, 234), trees=[(0, 0, 186, 10, 20), (0, 20, 20, 220, 20), (166, 20, 20, 220, 20)])),
    'JC': ('Bethpage Black', 4, 5, '', dict(land='park', fairway=[[(88, 206), (70, 174), 40], [(104, 132), (110, 104), 38], [(86, 74), (92, 60), 28]], bunkers=[(90, 152, 34, 9), (110, 82, 32, 8), (58, 70, 8, 9), (40, 190, 8, 11)], green=(92, 42, 24, 14, 0), tee=(104, 236), line=[(76, 176), (108, 112)], trees=[(0, 0, 186, 10, 18), (0, 20, 26, 130, 14), (156, 20, 30, 220, 22)])),
    '10C': ('Lahinch', 4, 5, 'Klondyke', dict(land='dune', fairway=[[(94, 210), (98, 160), 34], [(94, 104), (90, 70), 34]], mid=blob([(40, 118), (94, 108), (154, 120), (146, 146), (94, 152), (46, 144)], '#6e7a3e') + blob([(60, 122), (94, 116), (132, 124), (94, 134)], '#a9b166'), green=(90, 46, 26, 16, 0), over=''.join(ellipse(x, y, 11, 9, '#6e7a3e') for x, y in ((40, 180), (150, 190), (34, 86), (150, 80))), tee=(94, 234), bunkers=[(60, 60, 7, 6)])),
    '9C': ('Waterville', 11, 5, 'Tranquility', dict(land='links', fairway=[[(94, 204), (110, 160), (82, 116), (94, 70), 32]], under=''.join(blob([(x, y), (x + 26, y - 8), (x + 38, y + 14), (x + 14, y + 24), (x - 4, y + 16)], '#7f8443') for x, y in ((18, 170), (134, 190), (20, 100), (140, 130), (10, 44), (142, 62), (130, 90), (34, 136))), green=(96, 46, 22, 15, 0), tee=(90, 234), line=[(108, 160), (84, 114)])),
    '8C': ('Old Head', 12, 5, '', dict(land='links', under=ocean([(-30, -30), (30, -30), (44, 30), (32, 90), (70, 130), (92, 170), (120, 196), (90, 216), (-30, 220)], '#6a5b4e'), fairway=[[(140, 176), (116, 134), (86, 96), (80, 66), 30]], green=(76, 42, 19, 14, 0), bunkers=[(102, 52, 7, 7)], tee=(66, 238), line=[(136, 170), (94, 100)])),
    '7C': ('Pikewood National', 8, 5, '', dict(land='pine', fairway=[[(110, 200), (128, 150), (100, 104), (84, 76), 32]], under=poly([(-40, 60), (40, 70), (56, 120), (60, 170), (40, 210), (-40, 220)], '#7d8577') + line('M14 84L30 110L18 140L34 174', '#565e52', 3), green=(82, 48, 22, 15, 0), bunkers=[(112, 58, 8, 7), (92, 130, 9, 6), (148, 124, 7, 9)], tee=(96, 236), line=[(124, 152), (96, 98)], trees=[(0, 0, 186, 14, 22), (0, 40, 34, 200, 18), (156, 30, 30, 210, 24)])),
    '6C': ('Sheep Ranch', 11, 5, '', dict(land='dune', under=ocean([(-30, -30), (216, -30), (216, 20), (150, 26), (100, 12), (40, 26), (-30, 60)], '#b79c78'), fairway=[[(120, 206), (90, 160), (100, 110), (82, 76), 46]], green=(80, 52, 23, 15, 0), over=''.join(ellipse(x, y, 8, 5, '#fffdf4') + ellipse(x + 8, y - 2, 3.200, 2.800, '#3b3a38') for x, y in ((38, 140), (52, 156), (150, 120))), tee=(126, 234), line=[(94, 160), (98, 108)])),
    '5C': ('Kiawah Island|Ocean Course', 2, 5, '', dict(land='sand', water=[[(-30, 150), (50, 156), (120, 178), (216, 170), (216, 196), (120, 204), (40, 184), (-30, 184)], [(96, 88), (150, 92), (216, 80), (216, 104), (140, 112), (92, 104)]], fairway=[[(104, 156), (74, 130), (62, 90), 34]], green=(88, 52, 22, 15, 20), bunkers=[(54, 58, 9, 9), (116, 60, 7, 8), (40, 116, 7, 14)], tee=(126, 230), line=[(100, 156), (64, 100)])),
    '4C': ('Sand Hills', 1, 5, '', dict(land='dune', under=''.join(blob([(x, y), (x + 30, y - 10), (x + 44, y + 16), (x + 16, y + 28)], '#a89c5c') for x, y in ((4, 60), (140, 40), (0, 130), (146, 170))), fairway=[[(100, 176), (74, 130), (86, 80), 42]], green=(94, 46, 23, 16, 0), bunkers=[(130, 134, 16, 20), (40, 104, 12, 14), (62, 60, 10, 9), (124, 62, 9, 11), (100, 74, 9, 4)], tee=(128, 232), line=[(96, 176), (78, 120)])),
    '3C': ('Shinnecock Hills', 16, 5, '', dict(land='links', fairway=[[(120, 204), (90, 164), (108, 116), (90, 72), 32]], green=(90, 50, 20, 14, 0), bunkers=[(62, 62, 9, 6), (118, 68, 8, 6), (64, 104, 8, 6), (134, 126, 8, 6), (66, 140, 8, 6), (128, 90, 7, 5), (116, 168, 8, 6), (62, 176, 8, 6)], stand=house(118, 28, 70, 30, '#d9bd93', '#7d6a62'), tee=(124, 234), line=[(94, 164), (106, 116)])),
    '2C': ('Baltusrol Lower', 17, 5, '', dict(land='park', fairway=[[(96, 210), (90, 170), 38], [(94, 112), (98, 72), 38]], bunkers=[(66, 144, 12, 7), (90, 136, 12, 7), (116, 146, 12, 7), (92, 154, 11, 5), (62, 60, 8, 9), (134, 60, 8, 9), (78, 74, 9, 5), (116, 76, 9, 5)], green=(98, 46, 25, 15, 0), tee=(100, 236), trees=[(0, 0, 186, 12, 20), (0, 20, 26, 220, 24), (160, 20, 26, 220, 24)])),
}
def ball(x, y, r):
    dots = ''.join(ellipse(round(x + dx * r * .2 + (r * .1 if dy % 2 else 0), 1), round(y + dy * r * .175, 1), r * .062, r * .062, '#c9d1cc') for dy in range(-4, 5) for dx in range(-4, 5) if ((dx + (.5 if dy % 2 else 0)) * .2) ** 2 + (dy * .175) ** 2 < .66)
    return ellipse(x, y, r, r, '#fff') + dots
def courses_back():
    stripes = ''.join(poly([(x, 0), (x + 24, 0), (x - 176, 350), (x - 200, 350)], '#24614a') for x in range(24, 460, 48))
    return card(f'<defs><clipPath id="c"><rect x="11" y="11" width="228" height="328" rx="7"/></clipPath></defs><g clip-path="url(#c)">{rect(0, 0, 250, 350, PINE)}{stripes}</g><rect x="18" y="18" width="214" height="314" rx="4" fill="none" stroke="#e6c36a" stroke-width="2"/>{ellipse(125, 175, 66, 66, PINE, 'stroke="#e6c36a" stroke-width="3"')}{ball(125, 175, 48)}', CREAM)
