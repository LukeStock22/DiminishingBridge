"""Draws the extra card decks into public/cards/<deck>. Needs: pip install fonttools brotli
The famous holes are drawn last and need more: pip install numpy scipy pillow skia-python
Run from the repository: python3 scripts/make-decks.py"""
from deck_art import *
from golf_art import courses, courses_back
import style_art as style

# ---- Midnight: a night sky with gold line work.
def midnight(rank, s, four):
    ink = {'S': '#f3ecd6', 'C': '#7edca2' if four else '#f3ecd6', 'H': '#ff8d80', 'D': '#8bbcff' if four else '#ff8d80'}[s]
    gold = '#e3bd72'
    edge = f'<rect x="7" y="7" width="236" height="336" rx="8" fill="none" stroke="{gold}" stroke-opacity=".55" stroke-width="1.5"/>'
    edge += f'<rect x=".6" y=".6" width="248.8" height="348.8" rx="12" fill="none" stroke="#7f93c4" stroke-width="1.2"/>'
    corner = text(SERIF, rank, 17, 19, 34, ink, 30) + suit(s, 31, 74, 25, ink)
    if rank == 'A':
        mid = ring(125, 175, 66, 80, 40, gold, 1.6) + ring(125, 175, 84, 88, 40, gold, 1.6) + f'<circle cx="125" cy="175" r="60" fill="#0b1322" stroke="{gold}" stroke-width="2"/>' + suit(s, 125, 175, 76, ink)
    elif rank in 'JQK':
        p = dict(ink=ink, robe='#3f68ad' if s in 'SC' else '#8c3846', trim=gold, skin='#f0d9bd', hair={'S': '#e9e2cd', 'C': '#a86f43', 'H': '#d99a4e', 'D': '#5b4a63'}[s], line='#0b1322')
        stars = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{gold}"/>' for x, y, r in ((66, 118, 1.8), (76, 100, 1.2), (188, 132, 1.4), (62, 140, 1.1)))
        frame = f'<rect x="53" y="40" width="144" height="270" rx="6" fill="#182849" stroke="{gold}" stroke-width="1.8"/>' + turned(stars)
        mid = court(rank, s, p, frame)
    else:
        mid = pips(rank, s, ink)
    return card(mid + turned(corner), '#263c6b', edge)
def midnight_back():
    gold = '#e3bd72'
    star = 'M0-10L2.200-2.200L10 0L2.200 2.200L0 10L-2.200 2.200L-10 0L-2.200-2.200Z'
    spots = ((52, 52, 1), (198, 58, .7), (82, 92, .5), (170, 100, .6), (42, 120, .6), (212, 128, .9), (125, 50, .8), (60, 156, .45), (192, 158, .45))
    sky = ''.join(f'<path transform="translate({x} {y}) scale({k})" fill="{gold}" d="{star}"/>' for x, y, k in spots)
    moon = f'<circle cx="125" cy="175" r="56" fill="#0b1322" stroke="{gold}" stroke-width="2"/>' + ring(125, 175, 63, 74, 48, gold, 1.6) + f'<path fill="{gold}" d="M140 137A42 42 0 1 0 140 213A34 34 0 1 1 140 137Z"/>' + f'<path transform="translate(146 175) scale(1.3)" fill="{gold}" d="{star}"/>'
    edge = f'<rect x="1.500" y="1.500" width="247" height="347" rx="11" fill="none" stroke="{gold}" stroke-width="3"/><rect x="14" y="14" width="222" height="322" rx="6" fill="none" stroke="{gold}" stroke-width="1.6"/>'
    return card(turned(sky) + moon, '#16233f', edge)

# ---- Art deco: cream, emerald and burgundy with stepped gold corners.
def deco(rank, s, four):
    ink = {'S': '#173c36', 'C': '#1f7a45' if four else '#173c36', 'H': '#9e2b38', 'D': '#1f5c9e' if four else '#9e2b38'}[s]
    gold = '#b98a3a'
    step = f'<path fill="none" stroke="{gold}" stroke-width="1.6" d="M58 10H240V292M62 15H235V288"/><path fill="none" stroke="{gold}" stroke-width="1.6" d="M192 340H10V58M188 335H15V62"/>'
    corner = text(SERIF, rank, 14, 15, 36, ink, 31) + suit(s, 29, 73, 26, ink)
    if rank == 'A':
        rays = ring(125, 175, 50, 92, 24, gold, 2.4) + ring(125, 175, 50, 76, 24, ink, 2.4, pi / 24, 2 * pi + pi / 24)
        mid = rays + f'<circle cx="125" cy="175" r="47" fill="#fbf4e2" stroke="{gold}" stroke-width="3"/>' + suit(s, 125, 175, 62, ink)
    elif rank in 'JQK':
        p = dict(ink=ink, robe='#1f5a4e' if s in 'SC' else '#9e2b38', trim='#d7a94f', skin='#f7dfc4', hair={'S': '#2b2a2a', 'C': '#8a5a34', 'H': '#c98235', 'D': '#5d3a2e'}[s], line='#2a2420')
        fan = f'<g opacity=".55">{ring(125, 175, 30, 128, 26, gold, 1.3, pi, 2 * pi)}</g>'
        frame = f'<defs><clipPath id="f"><rect x="53" y="40" width="144" height="270"/></clipPath></defs><rect x="53" y="40" width="144" height="270" fill="#fbf4e2" stroke="{gold}" stroke-width="2.4"/><g clip-path="url(#f)">{turned(fan)}</g>'
        mid = court(rank, s, p, frame)
    else:
        mid = pips(rank, s, ink)
    return card(mid + turned(corner), '#f8efda', step)
def deco_back():
    gold, r, body = '#dcb25c', 25, []
    # Rows are drawn from the top, so each one overlaps the fans above it.
    for row in range(0, 28):
        y = 24 + row * 12.5
        for col in range(-1, 6):
            x = 12.5 + col * 50 + (25 if row % 2 else 0)
            body.append(f'<use href="#s" x="{x}" y="{y}"/>')
    fan = f'<g id="s">' + ''.join(f'<circle r="{q}" fill="{c}" stroke="{gold}" stroke-width="1.3"/>' for q, c in ((25, '#14483f'), (18, '#1b5b4f'), (11, '#14483f'), (4, gold))) + '</g>'
    badge = f'<path fill="#f8efda" stroke="{gold}" stroke-width="4" d="M125 112L178 175L125 238L72 175Z"/><path fill="none" stroke="#14483f" stroke-width="1.6" d="M125 124L168 175L125 226L82 175Z"/>' + suit('S', 125, 174, 48, '#14483f')
    return card(f'<defs>{fan}<clipPath id="b"><rect x="13" y="13" width="224" height="324" rx="5"/></clipPath></defs><g clip-path="url(#b)">{"".join(body)}</g><rect x="13" y="13" width="224" height="324" rx="5" fill="none" stroke="#14483f" stroke-width="3"/>{badge}', '#f8efda')

# ---- Large print: one huge rank and suit, readable across a room.
def large(rank, s, four):
    ink = {'S': '#14171c', 'C': '#12823f' if four else '#14171c', 'H': '#d3202f', 'D': '#1767cf' if four else '#d3202f'}[s]
    return card(text(SANS, rank, 13, 20, 118, ink, 80) + suit(s, 63, 193, 82, ink) + suit(s, 178, 268, 118, ink), '#ffffff')
def large_back():
    rows = ''.join(suit('SHCD'[(i + j) % 4], 40 + i * 42.500, 46 + j * 43, 24, '#ffffff', extra=f'opacity="{.9 if (i + j) % 2 else .45}"') for i in range(5) for j in range(7))
    return card(f'<rect x="12" y="12" width="226" height="326" rx="7" fill="#c62a36"/>{rows}', '#ffffff')

# ---- Color block: the whole card is its suit's color.
BLOCK = {'S': ('#262b36', '#3a4150'), 'H': ('#c9303c', '#dd5059'), 'D': ('#2465c4', '#4481d8'), 'C': ('#1d7f4b', '#36996a')}
def block(rank, s, four=False):
    base, tint = BLOCK[s]
    white = '#ffffff'
    corner = text(SANS, rank, 17, 20, 42, white, 44) + suit(s, 37, 88, 34, white)
    if rank == 'A':
        mid = suit(s, 142, 190, 210, tint) + suit(s, 142, 190, 104, white)
    elif rank in 'JQK':
        p = dict(ink=white, robe=base, trim='#ffd166', skin='#ffe6cf', hair={'S': '#8f97a8', 'C': '#7a4a2a', 'H': '#3b2530', 'D': '#e0a64e'}[s], line='#1b1e26')
        mid = f'<g transform="translate(17 0)">{court(rank, s, p, f"""<rect x="53" y="40" width="144" height="270" rx="10" fill="{tint}"/>""")}</g>'
    else:
        mid = f'<circle cx="250" cy="350" r="190" fill="{tint}" opacity=".5" clip-path="url(#c)"/><defs><clipPath id="c"><rect width="250" height="350" rx="12.5"/></clipPath></defs><g transform="translate(17 0)">{pips(rank, s, white, 38)}</g>'
    return card(mid + corner, base)
def block_back():
    q = ((0, 0, 'S'), (125, 0, 'H'), (0, 175, 'D'), (125, 175, 'C'))
    body = ''.join(f'<rect x="{x}" y="{y}" width="125" height="175" fill="{BLOCK[s][0]}"/>' + suit(s, x + 62.500, y + 87.500, 92, BLOCK[s][1]) + suit(s, x + 62.500, y + 87.500, 40, '#fff') for x, y, s in q)
    return card(f'<defs><clipPath id="c"><rect x="8" y="8" width="234" height="334" rx="7"/></clipPath></defs><g clip-path="url(#c)">{body}<path stroke="#fff" stroke-width="7" d="M125 0V350M0 175H250"/></g>', '#ffffff')

def main():
    for name, draw, back, colors in (('midnight', midnight, midnight_back, True), ('deco', deco, deco_back, True), ('large', large, large_back, True), ('block', block, block_back, False), ('courses', courses, courses_back, True),
                                    *((n, getattr(style, n), getattr(style, n + '_back'), True) for n in ('neon', 'blueprint', 'glass', 'pixel', 'botanical'))):
        folder = out / name
        folder.mkdir(parents=True, exist_ok=True)
        (folder / 'back.svg').write_text(back())
        for s in 'DCHS':
            for rank in ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']:
                (folder / f'{rank}{s}.svg').write_text(draw(rank, s, False))
                if colors and s in 'DC':
                    (folder / f'{rank}{s}-4.svg').write_text(draw(rank, s, True))
    from pencil_art import pencil_holes
    (out / 'holes').mkdir(exist_ok=True)
    pencil_holes(out / 'holes')

# The pencil drawings use several processes, which may load this file again.
if __name__ == '__main__':
    main()
