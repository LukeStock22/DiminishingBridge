"""The famous holes deck as colored pencil and ink on white paper, like the family deck.
Reads the layouts in golf_art.py. Also needs: pip install numpy scipy pillow skia-python"""
import re
import tempfile
from multiprocessing import Pool
from zlib import crc32
import numpy as np
import skia
from fontTools.pens.svgPathPen import SVGPathPen
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates, rotate, zoom
from deck_art import SUITS, H, W, Path, TTFont, cos, instantiateVariableFont, out, pi, sin
import golf_art as golf

S = 4                       # drawn at four pixels a unit, saved at two
OX, OY = 32, 24             # where a layout's top left lands on the card
WW, HH = W * S, H * S
def rgb(c):
    c = c if len(c) == 7 else '#' + ''.join(x * 2 for x in c[1:])
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
INK = rgb('#33322f')

def equalize(a):
    ranks = np.empty(a.size, np.float32)
    ranks[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size, dtype=np.float32)
    return ranks.reshape(a.shape)
def make_textures():
    r = np.random.default_rng(7)
    strokes = {}
    for angle in (0, 28, 55, -35):
        n = gaussian_filter1d(gaussian_filter1d(r.standard_normal((2300, 2300)).astype(np.float32), 30, axis=1), 1.5, axis=0)
        strokes[angle] = equalize(rotate(n, angle, reshape=False, order=1, mode='wrap')[300:2000, 300:2000])
    soft = lambda s: equalize(zoom(gaussian_filter(r.standard_normal((1700 // 8, 1700 // 8)), s / 8, mode='wrap'), 8, order=1)[:1696, :1696])
    return dict(strokes=strokes, grain=equalize(gaussian_filter(r.standard_normal((1696, 1696)), .8)), patch=soft(60), wobble=[soft(26) for _ in range(2)], fade=soft(22))
T = None

class Sheet:
    def __init__(self, name):
        self.r = np.random.default_rng(crc32(name.encode()))
        self.img = np.ones((HH, WW, 3), np.float32) * rgb('#fefefd')
        self.off = self.r.integers(0, 280, 2)
        self.solid = np.zeros((HH, WW), bool)
        y, x = np.mgrid[0:HH, 0:WW].astype(np.float32) / S
        # The drawing ends in loose strokes, and stays clear of the rank, the suit and the caption.
        edge = np.minimum.reduce([x - 9, 241 - x, y - 13, 286 - y])
        def clear(cx, cy, rx, ry): return (np.hypot((x - cx) / rx, (y - cy) / ry) - 1) * min(rx, ry)
        edge = np.minimum.reduce([edge, clear(20, 40, 36, 66), clear(230, 310, 36, 66)])
        self.fade = np.clip((edge + 14 * (self.tex(T['fade']) - .5)) / 13, 0, 1)
        self.inked = np.clip((edge + 8 * (self.tex(T['fade']) - .5)) / 6, 0, 1)
    def tex(self, t):
        a, b = self.off
        return t[a:a + HH, b:b + WW] if t.shape[0] >= a + HH and t.shape[1] >= b + WW else t[:HH, :WW]
    def mask(self, path, wobble=1.0):
        surface = skia.Surface.MakeRaster(skia.ImageInfo.MakeA8(WW, HH))
        c = surface.getCanvas()
        c.scale(S, S)
        c.translate(OX, OY)
        c.drawPath(path, skia.Paint(AntiAlias=True))
        m = surface.makeImageSnapshot().toarray(colorType=skia.kAlpha_8_ColorType).reshape(HH, WW).astype(np.float32) / 255
        ys, xs = np.nonzero(m)
        if not len(ys):
            return None
        pad = 26
        box = (slice(max(0, ys.min() - pad), min(HH, ys.max() + pad)), slice(max(0, xs.min() - pad), min(WW, xs.max() + pad)))
        m = m[box]
        if wobble:
            yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]].astype(np.float32)
            dy, dx = ((self.tex(w)[box] - .5) * 9 * wobble for w in T['wobble'])
            m = map_coordinates(m, [yy + dy, xx + dx], order=1)
        return m, box
    def pencil(self, m, box, color, angle=28, density=.6, strength=.8, fade=True):
        t, g = self.tex(T['strokes'][angle])[box], self.tex(T['grain'])[box]
        cover = np.clip((t - (1 - density) + .2) / .4, 0, 1) * (.62 + .38 * g) * strength * m
        if fade:
            cover = cover * np.clip(self.fade[box] * 1.7 - (1 - t) * .7, 0, 1)
        self.img[box] *= 1 - cover[..., None] * (1 - rgb(color))
    def clean(self, m, box):
        self.img[box] = self.img[box] * (1 - m[..., None]) + rgb('#fefefd') * m[..., None]
    def distance(self, m):
        inside = m > .5
        return distance_transform_edt(inside) - distance_transform_edt(~inside)
    def ink(self, d, box, width=1.0, at=0.0, strength=.9, color=INK, gaps=0.0):
        """A pen line along the edge, a little uneven, or along a line set `at` units inside it."""
        g = self.tex(T['patch'])[box]
        w = width * S * (.36 + .3 * g)
        a = np.clip(w - np.abs(gaussian_filter(d, .8) - at * S) + .5, 0, 1) * strength * self.inked[box]
        if gaps:
            a = a * np.clip((self.tex(T['wobble'][0])[box] - gaps) * 9, 0, 1)
        self.img[box] = self.img[box] * (1 - a[..., None]) + color * a[..., None]
    def stroke(self, path, width, color=INK, strength=.9):
        paint = skia.Paint(Style=skia.Paint.kStroke_Style, StrokeWidth=width, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join)
        filled = skia.Path()
        paint.getFillPath(path, filled, None, 8)
        got = self.mask(filled, .6)
        if got:
            m, box = got
            a = m * strength * self.inked[box]
            self.img[box] = self.img[box] * (1 - a[..., None]) + (color if isinstance(color, np.ndarray) else rgb(color)) * a[..., None]

    # The materials.
    def water(self, path, surf=True):
        got = self.mask(path)
        if not got: return
        m, box = got
        d = self.distance(m)
        self.clean(m, box)
        self.pencil(m, box, '#b9ecf2', 0, .8, .75)
        self.pencil(m, box, '#4cc0dc', 0, .42, .8)
        self.pencil(m, box, '#3f86d0', 0, .16, .65)
        self.pencil(m, box, '#8a7fd0', 0, .1, .6)
        self.pencil(m * np.clip(1 - d / (5 * S), 0, 1), box, '#2f86bd', 28, .55, .7)
        if surf:
            for at, gap in ((2.6, .3), (5.2, .55)):
                self.ink(d, box, .55, at, .65, rgb('#2b6f9e'), gap)
        self.ink(d, box, 1.15)
    def grass(self, path, colors, angle=55, stripes=None, line=1.0):
        got = self.mask(path)
        if not got: return
        m, box = got
        d = self.distance(m)
        self.clean(m, box)
        light, mid, dark = colors
        self.pencil(m, box, light, angle, .95, .85)
        self.pencil(m, box, mid, angle, .5, .75)
        if stripes:
            yy, xx = np.mgrid[box[0], box[1]].astype(np.float32) / S
            band = np.clip(np.sin((yy * cos(.5) + xx * sin(.5)) * 2 * pi / stripes) * 4 + .5, 0, 1)
            self.pencil(m * band, box, mid, -35, .7, .6)
        self.pencil(m * np.clip(1 - d / (4.5 * S), 0, 1), box, dark, 28, .5, .8)
        self.ink(d, box, line)
    def sand(self, path):
        got = self.mask(path, .7)
        if not got: return
        m, box = got
        d = self.distance(m)
        self.clean(m, box)
        self.pencil(m, box, '#ffedbd', 28, .9, .85)
        lip = np.clip(1 - d / (3.4 * S), 0, 1)
        gy = np.gradient(gaussian_filter(m, 3), axis=0)
        self.pencil(m * lip * (gy > 0), box, '#c08a52', 55, .75, .85)
        self.pencil(m * lip * (gy > 0), box, '#8f7fc0', 28, .3, .6)
        dots = self.r.random(m.shape) > .9985
        self.img[box] *= 1 - (gaussian_filter(dots.astype(np.float32), 1.0) * 5 * m * (d > 5)).clip(0, .7)[..., None] * (1 - rgb('#8a6237'))
        self.ink(d, box, 1.05)
    def solid_fill(self, path, color, line=.85, angle=28, wobble=.6, density=.85):
        got = self.mask(path, wobble)
        if not got: return
        m, box = got
        d = self.distance(m)
        self.clean(m, box)
        c = rgb(color)
        self.pencil(m, box, color, angle, density, .8)
        shade = '#%02x%02x%02x' % tuple(int(v * 255) for v in np.clip(c * np.array([.72, .7, .86]), 0, 1))
        self.pencil(m, box, shade, -35, .3, .6)
        if line: self.ink(d, box, line)
    def rock(self, path):
        got = self.mask(path)
        if not got: return
        m, box = got
        d = self.distance(m)
        self.clean(m, box)
        self.pencil(m, box, '#e3cdb0', 55, .9, .85)
        self.pencil(m, box, '#a98a6c', -35, .45, .8)
        self.pencil(m, box, '#8b80b8', 55, .2, .6)
        cracks = (np.abs(self.tex(T['wobble'][1])[box] % .24 - .12) < .005) & (self.tex(T['wobble'][0])[box] > .4)
        self.img[box] *= 1 - (gaussian_filter(cracks.astype(np.float32), .7) * m * (d > 3) * self.inked[box])[..., None] * .75
        self.ink(d, box, 1.1)

def circle(x, y, rx, ry=None):
    p = skia.Path()
    p.addOval(skia.Rect.MakeLTRB(x - rx, y - (ry or rx), x + rx, y + (ry or rx)))
    return p
def union(paths):
    whole = skia.Path()
    for p in paths:
        whole = skia.Op(whole, p, skia.PathOp.kUnion_PathOp)
    return whole
def svg_path(d):
    from fontTools.svgLib.path import parse_path
    from fontTools.pens.basePen import BasePen
    p = skia.Path()
    class Pen(BasePen):
        def _moveTo(self, a): p.moveTo(*a)
        def _lineTo(self, a): p.lineTo(*a)
        def _curveToOne(self, a, b, c): p.cubicTo(*a, *b, *c)
        def _closePath(self): p.close()
        def _endPath(self): pass
    parse_path(d, Pen(None))
    return p
def wide(path, width):
    filled = skia.Path()
    skia.Paint(Style=skia.Paint.kStroke_Style, StrokeWidth=width, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join).getFillPath(path, filled, None, 8)
    return filled
def elements(svg):
    """The shapes in a layout's own drawing: (path, fill, stroke, stroke width)."""
    for tag, body in re.findall(r'<(path|ellipse|rect) ([^>]*?)/>', svg):
        at = dict(re.findall(r'([\w-]+)="([^"]*)"', body))
        f = lambda k, o=0: float(at.get(k, o))
        if tag == 'path': p = svg_path(at['d'])
        elif tag == 'ellipse': p = circle(f('cx'), f('cy'), f('rx'), f('ry'))
        else:
            p = skia.Path()
            p.addRoundRect(skia.Rect.MakeXYWH(f('x'), f('y'), f('width'), f('height')), f('rx'), f('rx'))
        yield p, at.get('fill', 'none'), at.get('stroke'), f('stroke-width', 1), 'stroke-dasharray' in at

GREENS = {  # rough: light, mid, dark
    'park': ('#cfe8a8', '#7fbf6a', '#3f8a58'), 'links': ('#ece2a4', '#c9c268', '#93a552'), 'sand': ('#f6e3b4', '#dcbd7a', '#a9a35c'),
    'pine': ('#c4e2ae', '#74b27a', '#387a62'), 'dune': ('#dfe3a2', '#aabb62', '#7a9850'), 'desert': ('#f8d9b2', '#e0a56c', '#b9784a'), 'rock': ('#d3e2ae', '#93b878', '#5f8a62'),
}
FAIRWAY, GREEN = ('#c3ec93', '#7fce6c', '#3f9a58'), ('#e9fb9c', '#c0ec5a', '#69b84e')
FLOWERS = {c: c for c in golf.GORSE + golf.AZALEA}
SCRUB = {'#4c7044', '#6d8a4c', '#a68b52'}

def tuft(sheet, x, y, color, k=1):
    sheet.stroke(svg_path(f'M{x:.1f} {y:.1f}q{-.4 * k} {-2 * k} {-2 * k} {-3.4 * k}M{x + k:.1f} {y:.1f}q0 {-2.4 * k} {.4 * k} {-4.4 * k}M{x + 2 * k:.1f} {y:.1f}q{.4 * k} {-2 * k} {2.2 * k} {-3.2 * k}'), .55, color, .85)
def tree(sheet, x, y, q, pine):
    r = sheet.r
    ink = lambda d, w=.8: sheet.stroke(svg_path(d), w)
    if pine:
        h, w = q * 2.7, q * .95
        points = [(x, y - h)]
        for i in range(1, 5):
            points += [(x + w * i / 4, y - h + h * .88 * i / 4), (x + w * i / 4 * .55, y - h + h * .88 * i / 4 - h * .03)]
        points = points[:-1]
        left = [(2 * x - a, b) for a, b in points[:0:-1]]
        shape = svg_path('M' + 'L'.join(f'{a + r.uniform(-.5, .5):.1f} {b + r.uniform(-.5, .5):.1f}' for a, b in points + left) + 'Z')
        colors = ('#a9d6a0', '#4f9a6c', '#2c5f6e')
        foot = y - h * .12
    else:
        shape = union([circle(x + q * .62 * cos(a), y - q * 1.25 + q * .5 * sin(a), q * r.uniform(.42, .56)) for a in np.arange(7) * 2 * pi / 7 + r.uniform(0, 1)] + [circle(x, y - q * 1.25, q * .7)])
        colors = r.choice([('#d9f0a0', '#86c65c', '#3e8a55'), ('#cdeaa0', '#6fb562', '#37795a'), ('#e2f0a2', '#a3cb58', '#5a944c')])
        foot = y - q * .35
    ground = sheet.mask(circle(x + q * .5, y + .5, q * 1.0, q * .3))
    if ground: sheet.pencil(*ground, '#6d78b0', 0, .7, .6)
    sheet.stroke(svg_path(f'M{x} {foot}V{y}'), q * .3, '#7b5236')
    got = sheet.mask(shape, .5)
    if not got: return
    m, box = got
    d = sheet.distance(m)
    sheet.clean(m, box)
    yy, xx = np.mgrid[box[0], box[1]].astype(np.float32) / S
    shade = np.clip(((xx - OX - x) * .6 + (yy - OY - y + q * 1.2) * .8) / q + .45, 0, 1)
    sheet.pencil(m, box, colors[0], 55, .95, .9)
    sheet.pencil(m * (.35 + .65 * shade), box, colors[1], 55, .7, .9)
    sheet.pencil(m * shade, box, colors[2], -35, .5, .9)
    sheet.ink(d, box, .85)
    if not pine:
        for _ in range(3):
            a, b = x + r.uniform(-.5, .4) * q, y - q * (1.25 + r.uniform(-.4, .4))
            ink(f'M{a:.1f} {b:.1f}q{q * .16:.1f} {q * .16:.1f} {q * .32:.1f} 0', .5)

def bush(sheet, p, color, x, y, q):
    p = union([circle(x + q * .6 * cos(a), y + q * .32 * sin(a), q * .5) for a in np.arange(5) * 2 * pi / 5])
    got = sheet.mask(p, .4)
    if not got: return
    m, box = got
    sheet.clean(m, box)
    sheet.pencil(m, box, '#7fb765' if color not in SCRUB else color, 55, .75, .8)
    sheet.ink(sheet.distance(m), box, .6, strength=.75)
    if color not in SCRUB and color != '#6b7a34':
        for _ in range(5):
            a, b = x + sheet.r.uniform(-.8, .8) * q, y + sheet.r.uniform(-.5, .5) * q
            sheet.solid_fill(circle(a, b, q * .34), '#f7a8c4' if color == '#fff' else color, 0, wobble=0, density=1)

def ornament(sheet, svg, land):
    """Draws a layout's own shapes in pencil, choosing the material from the flat color."""
    list_ = list(elements(svg))
    for i, (p, fill, stroke, width, dashed) in enumerate(list_):
        b = p.getBounds()
        cx, cy, q = b.centerX() if callable(getattr(b, 'centerX', None)) else (b.left() + b.right()) / 2, (b.top() + b.bottom()) / 2, b.width() / 2
        if fill == 'none':
            if stroke == golf.WATER: sheet.water(wide(p, width + 1.5), False)
            elif stroke == '#fff' and width < 2: sheet.stroke(p, .7)
            elif width < 4: sheet.stroke(p, min(width, 1.1) * .8)
            elif stroke in ('#57a85b',): sheet.grass(wide(p, width), FAIRWAY)
            else: sheet.solid_fill(wide(p, width), stroke, .9)
        elif fill == golf.WATER:
            if stroke == '#eaf6f2': continue
            if width > 5: sheet.rock(wide(p, width + 4))
            sheet.water(p)
        elif fill == golf.SAND: sheet.sand(p)
        elif fill in ('#8f8371', '#7d8577'): sheet.rock(p)
        elif fill in ('#8f9fae', '#66788f'): sheet.solid_fill(p, '#9db4dc', 1, 55, density=.7)
        elif (fill in FLOWERS or fill in SCRUB) and q < 9 and stroke is None and b.height() < b.width(): bush(sheet, p, fill, cx, cy, q)
        elif q < 3.2 and stroke is None and fill not in ('#fff',): sheet.solid_fill(p, fill, .4, wobble=0, density=1)
        elif fill in ('#6e7a3e', '#7d7a3c', '#5f6b3a', '#454f2b', '#7f8443', '#a89c5c', '#8c9450'):
            sheet.grass(p, ('#d5dc98', '#a3b15a', '#6f8a4a'), 28)
            for _ in range(int(b.width() * b.height() / 130)):
                u, v = sheet.r.uniform(b.left(), b.right()), sheet.r.uniform(b.top(), b.bottom())
                if p.contains(u - 3, v) and p.contains(u + 4, v - 4): tuft(sheet, u, v, rgb('#5c6b34'), 1.5)
        elif fill in ('#a9b166', '#5aa85c', '#5ea35a', '#2d7048', '#7ea657'): sheet.grass(p, FAIRWAY)
        else: sheet.solid_fill(p, fill, .9)

def draw(job):
    key, target = job
    title, number, par, nick, spec = golf.HOLES[key]
    sheet = Sheet(title + str(number))
    everywhere = (np.ones((HH, WW), np.float32), (slice(0, HH), slice(0, WW)))
    light, mid, dark = GREENS[spec['land']]
    patch = sheet.tex(T['patch'])
    sheet.pencil(*everywhere, light, 28, .85, .62)
    sheet.pencil(patch, everywhere[1], mid, 28, .42, .55)
    sheet.pencil(np.clip(patch * 3 - 1.8, 0, 1), everywhere[1], dark, 55, .3, .45)
    r = sheet.r
    x, y, a, b, turn = spec['green']
    keep = [(x, y, a + 9, b + 9)]
    tufts = [(r.uniform(8, 178), r.uniform(6, 248)) for _ in range(34)]
    for tx, ty in tufts: tuft(sheet, tx, ty, rgb(dark) * .75)
    ornament(sheet, spec.get('under', ''), spec['land'])
    for w in spec.get('water', []): sheet.water(svg_path(golf.curve(w)))
    turned = lambda grow: (lambda p: (p.transform(skia.Matrix().setRotate(turn, x, y)), p)[1])(circle(x, y, a + grow, b + grow))
    ways = [wide(svg_path(golf.curve(points, False)), width) for *points, width in spec.get('fairway', [])]
    collar = [turned(7)] if spec.get('collar', True) else []
    ornament(sheet, spec.get('mid', ''), spec['land'])
    if ways or collar: sheet.grass(union(ways + collar), FAIRWAY, stripes=13)
    sheet.grass(turned(0), GREEN, 28, line=.9)
    for bx, by, bw, bh in spec.get('bunkers', []):
        sheet.sand(svg_path(golf.curve([(bx + bw * cos(q) * r.uniform(.8, 1.2), by + bh * sin(q) * r.uniform(.8, 1.2)) for q in (j * 2 * pi / 7 for j in range(7))])))
    ornament(sheet, spec.get('over', ''), spec['land'])
    # Trees stand up from the map, back row first, and never on the hole itself.
    hole = union(ways + [turned(10)] + [wide(svg_path(golf.curve(w)), 4) for w in spec.get('water', [])] + [svg_path(golf.curve(w)) for w in spec.get('water', [])] + [circle(*spec['tee'], 13)])
    spots = []
    for tx, ty, tw, th, n in spec.get('trees', []):
        for _ in range(n * 3):
            if len(spots) and n <= 0: break
            px, py, q = r.uniform(tx - 4, tx + tw + 4), r.uniform(ty + 8, ty + th + 12), r.uniform(7, 10)
            clear = not any(hole.contains(px + i * q, py - j * q) for i in (-1, 0, 1) for j in (0, 1.2, 2.2))
            cy, cx = int((py - q + OY) * S), int((px + OX) * S)
            if 0 <= cy < HH and 0 <= cx < WW and sheet.inked[cy, cx] < .95: continue
            if clear and all(np.hypot(px - u, (py - v) * 1.5) > 9.5 for u, v, _ in spots):
                spots.append((px, py, q)); n -= 1
            if n <= 0: break
    pines = {'pine': .8, 'park': .3, 'rock': .4, 'sand': .75, 'links': .35, 'dune': .3, 'desert': 0}[spec['land']]
    for px, py, q in sorted(spots, key=lambda s: s[1]): tree(sheet, px, py, q, r.random() < pines)
    ornament(sheet, spec.get('stand', ''), spec['land'])
    # The tee, the line of play and the flag.
    qx, qy = spec['tee']
    box = skia.Path(); box.addRoundRect(skia.Rect.MakeXYWH(qx - 9, qy - 6, 18, 12), 2, 2)
    sheet.grass(box, GREEN, 28)
    for side in (-4, 4): sheet.solid_fill(circle(qx + side, qy, 1.3), '#e23b44', .5, wobble=0, density=1)
    measure = skia.PathMeasure(svg_path(golf.curve([(qx, qy - 9), *spec.get('line', []), (x, y + 4)], False)), False)
    at = 0
    while at < measure.getLength():
        got = measure.getPosTan(at)
        point = got[0] if isinstance(got, tuple) else got
        sheet.solid_fill(circle(point.x(), point.y(), 1.05), '#ffffff', .75, wobble=0)
        at += 7
    sheet.solid_fill(circle(x, y, 2.4, 1), '#33322f', 0, wobble=0, density=1)
    sheet.stroke(svg_path(f'M{x} {y}V{y - 27}'), 1.2)
    sheet.solid_fill(svg_path(f'M{x} {y - 27}q6 -2 9 1t8 2q-4 3 -8 4t-9 3Z'), '#ea3b45', .9, wobble=0, density=1)

    page = Image.fromarray((np.clip(sheet.img, 0, 1) * 255).astype(np.uint8))
    label = f'{nick}, hole {number}, par {par}' if nick and '19' not in nick else f'{nick}, par {par}' if nick else f'Hole {number}, par {par}'
    pen = ImageDraw.Draw(page)
    def words(text, size, y, fill):
        size *= S
        font = ImageFont.truetype(FONTS[1], int(size))
        while font.getlength(text) > 136 * S: size -= 1; font = ImageFont.truetype(FONTS[1], int(size))
        pen.text((WW / 2, y * S), text, font=font, fill=fill, anchor='ms')
    words(title.replace('|', ', ' if 'Teeth' in title or 'Brabazon' in title or 'Albatros' in title else ' '), 15, 311, '#262522')
    words(label, 11.5, 327, '#5c5a55')
    rank, s = key[:-1], key[-1]
    for four in (False, True) if s in 'DC' else (False,):
        color = {'C': '#12803e', 'D': '#1a63bf'}[s] if four else '#262b29' if s in 'SC' else '#9c3a40'
        face = page.copy()
        corner = Image.new('L', (WW, HH), 0)
        glyph = Image.new('L', (400, 300), 0)
        ImageDraw.Draw(glyph).text((200, 220), rank, font=ImageFont.truetype(FONTS[0], 54 * S), fill=255, anchor='ms')
        glyph = glyph.crop(glyph.getbbox())
        glyph = glyph.resize((min(glyph.width, 35 * S), 38 * S), Image.LANCZOS)
        corner.paste(glyph, (28 * S - glyph.width // 2, 16 * S))
        surface = skia.Surface.MakeRaster(skia.ImageInfo.MakeA8(WW, HH))
        c = surface.getCanvas(); c.translate(28 * S, 78 * S); c.scale(.31 * S, .31 * S)
        c.drawPath(svg_path(SUITS[s]), skia.Paint(AntiAlias=True))
        shape = surface.makeImageSnapshot().toarray(colorType=skia.kAlpha_8_ColorType).reshape(HH, WW)
        mark = np.maximum(np.array(corner), shape)
        mark = Image.fromarray(np.maximum(mark, mark[::-1, ::-1]))
        face.paste(Image.new('RGB', (WW, HH), color), (0, 0), mark)
        face.resize((W * 2, H * 2), Image.LANCZOS).save(target / f'{key}{"-4" if four else ""}.webp', quality=78, method=6)

def draw_back(target):
    sheet = Sheet('back')
    sheet.fade[:], sheet.inked[:] = 1, 1
    def frame(inset, corner):
        p = skia.Path(); p.addRoundRect(skia.Rect.MakeLTRB(inset - OX, inset - OY, W - inset - OX, H - inset - OY), corner, corner)
        return p
    sheet.grass(frame(11, 7), ('#9fd6a4', '#3f9a6c', '#1f6560'), 28, line=1.2)
    cx, cy = W / 2 - OX, H / 2 - OY
    ring = lambda q: svg_path(golf.curve([(cx + q * (1.05 + .13 * sin(3 * t + q / 40)) * cos(t), cy + q * (1.32 + .1 * cos(2 * t + q / 30)) * sin(t)) for t in (i * pi / 6 for i in range(12))]))
    for q, colors in ((92, ('#aee0a0', '#58ad70', '#2f7d62')), (74, ('#bfe89c', '#74c06a', '#3f9058')), (56, FAIRWAY)): sheet.grass(ring(q), colors, 55, stripes=13 if q == 56 else None)
    sheet.grass(ring(37), GREEN, 28)
    for a in (.5, 2.3, 3.7, 5.4):
        x, y = cx + 62 * cos(a), cy + 80 * sin(a)
        sheet.sand(svg_path(golf.curve([(x + 12 * cos(t) * sheet.r.uniform(.8, 1.2), y + 8 * sin(t) * sheet.r.uniform(.8, 1.2)) for t in (j * 2 * pi / 7 for j in range(7))])))
    for x, y, q, pine in sorted([(8, 36, 10, 0), (26, 28, 9, 1), (160, 30, 10, 1), (178, 42, 10, 0), (4, 58, 9, 1), (182, 66, 9, 1), (4, 270, 10, 1), (20, 288, 10, 0), (40, 294, 9, 1), (182, 268, 10, 0), (168, 286, 10, 1), (146, 294, 9, 0)], key=lambda t: t[1]): tree(sheet, x, y, q, pine)
    sheet.solid_fill(circle(cx, cy + 14, 5, 2), '#33322f', 0, wobble=0, density=1)
    sheet.stroke(svg_path(f'M{cx} {cy + 14}V{cy - 48}'), 2)
    sheet.solid_fill(svg_path(f'M{cx} {cy - 48}q12 -4 18 2t17 4q-8 6 -17 8t-18 6Z'), '#ea3b45', 1.1, wobble=0, density=1)
    sheet.solid_fill(circle(cx + 15, cy + 19, 4), '#ffffff', 1, wobble=0)
    for inset, w in ((11, 1.6), (15, .8)): sheet.stroke(frame(inset, 7 if inset == 11 else 4), w)
    Image.fromarray((np.clip(sheet.img, 0, 1) * 255).astype(np.uint8)).resize((W * 2, H * 2), Image.LANCZOS).save(target / 'back.webp', quality=78, method=6)

FONTS = []
def start(fonts):
    global T
    FONTS[:] = fonts
    T = make_textures()
def pencil_holes(target, keys=None):
    folder = Path('node_modules/@fontsource-variable/source-serif-4/files')
    with tempfile.TemporaryDirectory() as tmp:
        fonts = []
        for style, weight in (('normal', 700), ('italic', 500)):
            f = TTFont(folder / f'source-serif-4-latin-wght-{style}.woff2')
            f = instantiateVariableFont(f, {'wght': weight})
            f.flavor = None
            fonts.append(f'{tmp}/{style}.ttf')
            f.save(fonts[-1])
        with Pool(initializer=start, initargs=(fonts,)) as pool:
            if not keys: pool.apply(draw_back, (target,))
            list(pool.imap_unordered(draw, [(k, target) for k in keys or golf.HOLES]))
