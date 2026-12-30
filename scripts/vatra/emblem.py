"""The mark of VATRA. The T in the middle of the word is a brazier, and the vault that rises from it is its fire.

Red is gold foil, green is bone-white, blue is amber glass with light behind it, black is the ground.
python scripts/vatra/emblem.py OUT_DIR
"""
import math
import pathlib
import random
import sys

W, H = 1100, 1000
CX = W / 2
GOLD, BONE, FIRE = '#ff0000', '#00ff00', '#0000ff'
#: The feet of the heroes, the lower edge of the fire.
SILL = 612
BASE = 922
CAPS = 206

# Capitals 120 high, thick 26, thin 8, wedge serifs. There is no bar in the A: a spark hangs there.
GLYPHS = {
    'V': (128, 'M0 0H54V6C46 7 44 10 47 18L76 92L103 20C106 11 103 7 94 6V0H128V6C120 8 116 12 112 22L74 121H65L20 16C16 8 10 7 0 6Z'),
    'A': (130, 'M63-3H73L115 104C118 111 123 113 130 114V120H79V114C88 113 90 110 87 102L60 30L33 101C30 110 32 113 42 114V120H2V114C11 112 15 108 19 98Z'),
    'R': (130, 'M0 0H62C92 0 106 14 106 34C106 52 94 62 76 66L112 107C116 112 121 114 130 114V120H96L50 67H42V101C42 110 45 113 55 114V120H0V114C12 113 16 110 16 101V19C16 10 12 7 0 6ZM42 8V59H54C70 59 79 51 79 34C79 16 70 8 54 8Z'),
    'В': (112, 'M0 0H60C86 0 98 11 98 29C98 43 90 52 76 56C96 60 108 71 108 88C108 109 93 120 64 120H0V114C12 113 16 110 16 101V19C16 10 12 7 0 6ZM42 8V53H52C66 53 72 45 72 30C72 15 66 8 52 8ZM42 61V101C42 109 46 112 56 112C73 112 81 104 81 87C81 70 73 61 56 61Z'),
    'Р': (106, 'M0 0H62C92 0 106 14 106 36C106 58 92 71 62 71H42V101C42 110 45 113 57 114V120H0V114C12 113 16 110 16 101V19C16 10 12 7 0 6ZM42 8V63H54C70 63 79 54 79 36C79 17 70 8 54 8Z'),
}
GLYPHS['А'] = GLYPHS['A']
SPARK = 'M63 56C62 70 76 80 77 96C77.500 108 70 116 60 116C50 116 43 108 43.500 97C44 86 52 82 54 72C57 76 58.500 79 58.500 83C63 76 65 66 63 56Z'
#: Where the letters stand, left edges in units of the capitals, measured from the middle of the T.
PLACES = {'VATRA': {0: -273, 1: -176, 3: 46, 4: 164}, 'ВАТРА': {0: -286, 1: -176, 3: 46, 4: 144}}


def path(d, fill, more=''):
    return f'<path d="{d}" fill="{fill}" fill-rule="evenodd" {more}/>'


def line(points, close=True):
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in points) + ('Z' if close else '')


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def ogee(half, high, n=40):
    """The right half of a vault that is also a flame: it swells like an arch and draws out into a tip. From the foot upwards."""
    mid = (half * 0.52, -high * 0.67)
    lower = bezier((half, 0), (half * 1.03, -high * 0.30), (half * 0.95, -high * 0.49), mid, n)
    upper = bezier(mid, (half * 0.26, -high * 0.78), (half * 0.10, -high * 0.86), (0, -high), n)
    return lower + upper[1:]


def outline(half, high, lean=0.0):
    """The whole vault, closed. `lean` lets only the tip follow the draught."""
    side = ogee(half, high)
    bend = lambda x, y: x + lean * max(0.0, (-y / high - 0.55) / 0.45) ** 2
    return [(CX + bend(x, y), SILL + y) for x, y in side] + [(CX + bend(-x, y), SILL + y) for x, y in side[::-1]]


def normals(points):
    out = []
    for i, _ in enumerate(points):
        a, b = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        n = math.hypot(dx, dy) or 1
        out.append((-dy / n, dx / n))
    return out


def tongue(x, y, angle, long, wide, curl):
    """One tongue of fire, cut like in wood: broad at its foot, bent, and sharp."""
    left, right = [], []
    for i in range(15):
        t = i / 14
        a = angle + curl * t * t
        # The spine is walked, so that the bend adds up.
        if i:
            x, y = x + math.cos(a) * long / 14, y + math.sin(a) * long / 14
        # Sharp at both ends, broadest where a third of it is over.
        w = wide * 2.1 * t ** 0.62 * (1 - t) ** 1.25
        left.append((x + math.sin(a) * w, y - math.cos(a) * w))
        right.append((x - math.sin(a) * w, y + math.cos(a) * w))
    return line(left + right[::-1])


def crown():
    """Tongues of fire around the vault, long and short by turns, and then only sparks."""
    d = []
    side = ogee(214, 424, 60)
    # Where along the vault, how long, how broad, how far it bends.
    row = ((0.20, 62, 9, -0.5), (0.31, 104, 13, -0.62), (0.42, 78, 10, -0.5), (0.52, 128, 15, -0.5), (0.62, 84, 11, -0.3), (0.72, 138, 15, -0.34), (0.82, 86, 10, -0.16), (0.905, 128, 13, -0.2))
    for s in (1, -1):
        for n, (k, long, wide, curl) in enumerate(row):
            x, y = side[int(k * (len(side) - 1))]
            a = math.radians(-58 - 26 * k)
            # Not quite the same on both sides: there is a draught in the vault.
            long *= 1 + 0.10 * math.sin(n * 2.4 + (s > 0) * 1.7)
            d.append(tongue(CX + s * x, SILL + y, a if s > 0 else math.pi - a, long, wide, s * curl + 0.10))
    d.append(tongue(CX - 1, SILL - 424, -1.66, 142, 17, 0.5))
    for x, y, q in ((-70, -545, 6), (74, -556, 7), (30, -580, 4), (142, -484, 5.5), (-150, -470, 5.5), (196, -404, 4.5), (-206, -388, 4.5), (-112, -566, 3.6)):
        d.append(line([(CX + x, SILL + y - q * 1.7), (CX + x + q, SILL + y), (CX + x, SILL + y + q * 1.7), (CX + x - q, SILL + y)]))
    return ''.join(path(p, GOLD) for p in d)


def stones():
    """The vault itself: dressed stones with open joints."""
    inner, outer = ogee(184, 392, 60), ogee(211, 432, 60)
    cuts = [0, 12, 23, 33, 42, 51, 60, 72, 85, 100, 120]
    out = []
    for s in (1, -1):
        for a, b in zip(cuts, cuts[1:]):
            ring = inner[a:b + 1] + outer[a:b + 1][::-1]
            mx, my = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
            long = math.hypot(inner[a][0] - inner[b][0], inner[a][1] - inner[b][1])
            k = 1 - 4.6 / long
            tx, ty = inner[b][0] - inner[a][0], inner[b][1] - inner[a][1]
            # Shorter along the arch only: the joints are open, the edges stay true.
            pts = []
            for x, y in ring:
                along = ((x - mx) * tx + (y - my) * ty) / long ** 2
                pts.append((CX + s * (x - tx * along * (1 - k)), SILL + y - ty * along * (1 - k)))
            out.append(path(line(pts), BONE))
        out.append(path(line([(CX + s * 178, SILL + 2), (CX + s * 218, SILL + 2), (CX + s * 218, SILL + 15), (CX + s * 178, SILL + 15)]), BONE))
    return ''.join(out)


# Seen from behind against the fire, feet at (0, 0), about 200 high. Only what makes a shape its own.
HEROES = {
    # Broad plates, a torn cloak, and the maul on the shoulder.
    'warrior': 'M-13-178C-14-194-8-202 0-206C8-202 14-194 13-178L15-168L27-170C45-172 57-160 58-142L50-130L62-96L56-78L44-84L44-62C50-42 54-26 58-12L45-20L40-6L30-18L30 0H9L5-22H-4L-9 0H-31L-30-16L-41-4L-46-20L-58-10C-55-26-50-42-44-64L-46-86L-58-80L-62-98L-50-130L-58-142C-57-160-45-172-27-170L-15-168Z'
    'M45-126L53-206H34V-246H92V-206H63L57-114Z',
    # A tall bent hat, wide sleeves, a robe that touches the ground.
    'warlock': 'M-40-160C-26-168-18-172-14-178C-10-204-4-220 14-236C20-240 30-238 38-230C28-230 22-226 20-218C17-206 18-192 20-178C26-172 34-168 44-160C34-154 26-152 18-152L30-142C42-132 52-112 70-104L60-84C48-86 38-92 30-98C32-64 40-34 50 0L38-7L28 0L14-7L2 0L-10-7L-22 0L-34-7L-48 0C-38-34-32-64-30-98C-38-92-48-86-60-84L-70-104C-52-112-42-132-30-142L-16-152C-26-152-32-154-40-160Z',
    # A hood, a short cloak, a quiver, and a bow as tall as its owner.
    'ranger': 'M-18-166C-19-186-10-198 1-200C12-198 19-186 18-168L28-160C38-152 42-138 44-122L52-92L42-84L33-104L30-86C36-70 38-58 38-44L25-50L24-26L28 0H9L6-46H-1L-9 0H-29L-24-26L-22-48L-36-40C-35-58-33-72-29-86L-33-108L-40-86L-50-92L-44-122C-42-140-37-154-28-160Z'
    'M-24-158L-40-196L-34-206L-30-196L-26-210L-21-198L-14-206L-8-164ZM58-190C92-148 92-52 58-10L55-13C80-56 80-144 55-187ZM54.5-187H57V-13H54.5Z',
    # A round cowl, a long robe, and a staff with a ring of light.
    'cleric': 'M-17-164C-18-184-10-194 0-195C10-194 18-184 17-164L28-158C38-150 40-138 41-124L52-88L42-82L31-104L29-88C36-56 41-28 43 0H-43C-41-28-36-56-29-88L-31-104L-42-82L-52-88L-41-124C-40-138-38-150-28-158Z'
    'M50-200H57V0H50ZM53.5-250A25 25 0 1 1 53.4-250ZM53.5-238A13 13 0 1 0 53.6-238Z',
}
#: Who stands where, how large, and turned round or not.
ORDER = (('warrior', -101, 0.76, True), ('ranger', -27, 0.70, True), ('warlock', 42, 0.72, False), ('cleric', 110, 0.76, False))


def heroes():
    """Black against the fire. Where one stands before the other, a line of light goes round him."""
    out = [f'<clipPath id="in"><path d="{line(outline(176, 378))}"/></clipPath>']
    for kind, x, k, flip in ORDER:
        t = f'transform="translate({CX + x} {SILL + 6}) scale({-k if flip else k} {k})"'
        rim = f'stroke-width="11" stroke-linejoin="round"'
        out.append(path(HEROES[kind], '#000', f'{t} stroke="#000" {rim}'))
        out.append(f'<g clip-path="url(#in)">{path(HEROES[kind], FIRE, f"""{t} stroke="{FIRE}" {rim}""")}</g>')
        out.append(path(HEROES[kind], '#000', t))
    return ''.join(out)


def sill():
    """The light on the threshold, and the shadows of the four in it."""
    top, low, near, far = SILL + 20, 662, 268, 180
    out = [path(line([(CX - far, top), (CX + far, top), (CX + near, low), (CX - near, low)]), GOLD)]
    for _, x, k, _ in ORDER:
        w = 25 * k
        out.append(path(line([(CX + x - w, top - 1), (CX + x + w, top - 1), (CX + x * 1.52 + w * 1.5, low + 1), (CX + x * 1.52 - w * 1.5, low + 1)]), '#000'))
    return ''.join(out)


def brazier():
    """The T. Its bar is the bowl that carries the fire, its stem the foot."""
    y = 676
    half = 286
    bar = f'M{CX - half} {y}H{CX + half}L{CX + half - 5} {y + 13}C{CX + half - 26} {y + 15} {CX + half - 34} {y + 24} {CX + half - 44} {y + 54}H{CX + half - 53}C{CX + half - 54} {y + 40} {CX + half - 66} {y + 33} {CX + half - 92} {y + 33}H{CX + 58}C{CX + 40} {y + 36} {CX + 24} {y + 50} {CX + 24} {y + 76}V{BASE - 40}C{CX + 24} {BASE - 20} {CX + 31} {BASE - 12} {CX + 54} {BASE - 10}V{BASE}H{CX - 54}V{BASE - 10}C{CX - 31} {BASE - 12} {CX - 24} {BASE - 20} {CX - 24} {BASE - 40}V{y + 76}C{CX - 24} {y + 50} {CX - 40} {y + 36} {CX - 58} {y + 33}H{CX - half + 92}C{CX - half + 66} {y + 33} {CX - half + 54} {y + 40} {CX - half + 53} {y + 54}H{CX - half + 44}C{CX - half + 34} {y + 24} {CX - half + 26} {y + 15} {CX - half + 5} {y + 13}Z'
    return path(bar, BONE)


def letters(text):
    # The bowl of the T hangs over its neighbours, so they are a little smaller.
    k = (BASE - 742) / 120
    out = []
    for i, x in PLACES[text].items():
        t = f'transform="translate({CX + x * k:.1f} {BASE - 120 * k:.1f}) scale({k:.4f})"'
        out.append(path(GLYPHS[text[i]][1], BONE, t))
        if text[i] in 'AА':
            out.append(path(SPARK, FIRE, t))
    return ''.join(out)


def mark(text):
    fire = path(line(outline(176, 378)), FIRE)
    return crown() + stones() + fire + sill() + brazier() + letters(text) + heroes()


def svg(body, ground='#000', box=(0, -34, W, H), scale=2):
    x, y, w, h = box
    back = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{ground}"/>' if ground else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" width="{w * scale}" height="{h * scale}">{back}{body}</svg>'


def inked(body, ground, gold='#c99a4b', bone='#efe6d2', fire='#ff9a34'):
    """The same mark in the colours of a screen."""
    for a, b in ((GOLD, gold), (BONE, bone), (FIRE, fire), ('#000', ground)):
        body = body.replace(f'"{a}"', f'"{b}"')
    return body


if __name__ == '__main__':
    out = pathlib.Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    ink = lambda body: inked(body, '#0b0a0a')
    for name, text in (('vatra', 'VATRA'), ('uk', 'ВАТРА')):
        (out / f'mark-{name}.svg').write_text(svg(ink(mark(text)), None, (120, 0, 860, 940), 1), encoding='utf-8')
        # The word alone, for places where the whole mark would be too small.
        (out / f'word-{name}.svg').write_text(svg(ink(brazier() + letters(text)), None, (120, 666, 860, 266), 1), encoding='utf-8')
