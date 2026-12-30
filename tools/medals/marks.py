"""The 23 medals as enamel pins, on a grid of 64 units, y downwards.

A pin is a pile of flat cells. Every cell is struck metal with a rim of wire around it, and its field is filled with
enamel. Later cells lie on top of earlier ones. Colours are names, see make.py:
r red, b blue, g green, y yellow, c cream, k ink, p pink, o orange, m bare metal.
`line(...)` is a wire on its own. A third value makes the wire of a small cell thinner. Nothing hangs in the air: every part
touches another one, as it would have to on a real pin.
"""
from math import cos, sin, pi


def dot(x, y, r, ry=None):
    ry = ry or r
    return f'M{x - r} {y}A{r} {ry} 0 0 1 {x + r} {y}A{r} {ry} 0 0 1 {x - r} {y}z'


def box(x, y, w, h, r=0):
    if not r:
        return f'M{x} {y}h{w}v{h}h{-w}z'
    return f'M{x + r} {y}h{w - 2 * r}a{r} {r} 0 0 1 {r} {r}v{h - 2 * r}a{r} {r} 0 0 1 {-r} {r}h{-(w - 2 * r)}a{r} {r} 0 0 1 {-r} {-r}v{-(h - 2 * r)}a{r} {r} 0 0 1 {r} {-r}z'


def star(x, y, r, k=0.46, n=5):
    pts = [(x + cos(-pi / 2 + i * pi / n) * (r if i % 2 == 0 else r * k), y + sin(-pi / 2 + i * pi / n) * (r if i % 2 == 0 else r * k)) for i in range(2 * n)]
    return 'M' + 'L'.join(f'{a:.3f} {b:.3f}' for a, b in pts) + 'z'


def line(d, w=1.0):
    return (d, None, w)


TRACK = {name: track for track, names in {
    'classic': 'winner regular finale jackpot collector clean rules',
    'social': 'storm combo crowd company rival host artist',
    'action': 'actions stack ears detector jump thief four loud vatra',
}.items() for name in names.split()}

PINS = {
    # A cup that has been carried around the room.
    'winner': [
        ('M15 12H5v7c0 9 6 14 14 15l-1-5c-5-1-8-4.500-8-10v-2h6zM49 12h10v7c0 9-6 14-14 15l1-5c5-1 8-4.500 8-10v-2h-6z', 'm'),
        (box(27, 38, 10, 12), 'm'),
        ('M18 48h28v5h3v6H15v-6h3z', 'k'),
        ('M14 7h36v14c0 12-7 19-18 19S14 33 14 21z', 'r'),
        (star(32, 21.5, 9.5), 'y'),
    ],
    # The mug that stands in the same place every evening.
    'regular': [
        ('M42 26h7a10 10 0 0 1 0 20h-9v-5h8a5 5 0 0 0 0-10h-6z', 'm'),
        ('M9 21h36v24a11 11 0 0 1-11 11H20A11 11 0 0 1 9 45z', 'r'),
        ('M9 21h36v7c-3 0-3 5-6.500 5S35 28 31 28s-3.500 8-7 8-3.500-6-7.500-6S13 33 9 33z', 'c'),
        line('M18 21c-4-5 4-9 0-16M27 21c-4-5 4-9 0-16M36 21c-4-5 4-9 0-16', 1.3),
    ],
    'clean': [
        ('M50 3l6 4L36 34l-6-4z', 'y'),
        ('M28 27l12 8.500-3.500 5-12-8.500z', 'm'),
        ('M24 32.500l12.500 8.500c1 6-1.500 12-7.500 19L5 43.500C11 36 17 32 24 32.500z', 'r'),
        line('M23.500 38L12 48M28 41.500L18.500 53M32.500 44.500L25.500 57', 1.0),
    ],
    # Two cherries: what everybody hopes for behind the glass of a slot machine.
    'jackpot': [
        ('M36 9c8-7 18-6 23 0-5 7-15 9-23 4z', 'g'),
        line('M36 11C28 17 22 25 19 36M37 11c3 8 6 15 7 24', 1.7),
        (dot(19, 45, 13), 'r'),
        (dot(45, 43, 13), 'r'),
        ('M10 44a9 9 0 0 1 7-7.500 12 12 0 0 1-7 7.500zM36 42a9 9 0 0 1 7-7.500 12 12 0 0 1-7 7.500z', 'c', 0.4),
    ],
    'storm': [
        ('M31 38h13l-5 9h8L29 63l4-11h-9z', 'y'),
        ('M16 43a12 12 0 0 1-2-23.800A17 17 0 0 1 46 15a14 14 0 0 1 3 28z', 'b'),
        (box(22, 22, 5, 8.5, 2.5), 'c'),
        (box(36, 22, 5, 8.5, 2.5), 'c'),
        ('M25 34h13c0 0-1 5-6.500 5S25 34 25 34z', 'k'),
    ],
    # Whoever is sent four cards should hear it coming.
    'four': [
        line('M43 17c2-7 8-9 12-5', 1.7),
        (star(56, 11, 8, 0.5, 6), 'o'),
        ('M35 12l12 8-4.500 7-12-8z', 'm'),
        (dot(27, 38, 22), 'k'),
        ('M15 32h5v5h5v5h-5v5h-5v-5h-5v-5h5zM35 27h6v14h3v5h-3v5h-6v-5H25v-4zM35 34l-4.500 7H35z', 'c'),
    ],
    'ears': [
        ('M7 5c8 2 14 7 17 13h16c3-6 9-11 17-13 2 10 0 18-3 24 0 14-9 24-22 31C19 53 10 43 10 29 7 23 5 15 7 5z', 'o'),
        ('M12 12c5 2 8 5 9.500 9L14 27c-2-4-3-9-2-15zM52 12c-5 2-8 5-9.500 9l7.500 6c2-4 3-9 2-15z', 'k'),
        ('M10 31c8 0 15 5 18 14l4 6 4-6c3-9 10-14 18-14-1 12-9 22-22 29C19 53 11 43 10 31z', 'c'),
        ('M15 32c4-1.500 8 0 10 5-5 1-9-.500-10-5zM49 32c-4-1.500-8 0-10 5 5 1 9-.500 10-5z', 'k', 0.5),
        ('M27 51h10l-5 6z', 'k'),
    ],
    'loud': [
        ('M19 39h11l5 18h-11z', 'm'),
        ('M8 23h13v19H8a4 4 0 0 1-4-4V27a4 4 0 0 1 4-4z', 'c'),
        ('M20 22L46 7v51L20 43z', 'g'),
        (dot(46, 32.5, 5, 25.5), 'y'),
        ('M49 22c4 6 4 15 0 21l6.500 5c7-9 7-22 0-31z', 'c', 0.8),
    ],
    # A wild card, still in the air.
    'finale': [
        ('M17.500 6L50 11.500a4.500 4.500 0 0 1 3.700 5.200L47 55.500a4.500 4.500 0 0 1-5.200 3.700L12 54a4.500 4.500 0 0 1-3.700-5.200L14.300 9.700A4.500 4.500 0 0 1 17.500 6z', 'k'),
        ('M31 32L33.300 18.700A13.500 13.500 0 0 0 17.700 29.700z', 'r', 0.7),
        ('M31 32L44.300 34.300A13.500 13.500 0 0 0 33.300 18.700z', 'b', 0.7),
        ('M31 32L28.700 45.300A13.500 13.500 0 0 0 44.300 34.300z', 'y', 0.7),
        ('M31 32L17.700 29.700A13.500 13.500 0 0 0 28.700 45.300z', 'g', 0.7),
    ],
    # He keeps every point he ever got.
    'collector': [
        (box(15, 45, 8, 12, 2), 'p'),
        (box(38, 45, 8, 12, 2), 'p'),
        line('M55 34c6 0 7-7 2-8-3 0-3 4 0 4', 1.3),
        (dot(33, 9.5, 7.5), 'y'),
        ('M32 16c14 0 24 8 24 19S46 53 32 53c-7 0-13-2-17-6-4-.500-7-2-10-5V32h4c1-4 3-7 6-10l-2-8c5 0 9 2 11 4 2.500-1.300 5-2 8-2z', 'p'),
        (box(25, 19.5, 16, 3.5, 1.7), 'k', 0.5),
        (dot(18, 31, 2.6), 'k', 0.4),
        ('M27 27c1-5-3-9-8-10 0 5 2 9 8 10z', 'r', 0.6),
    ],
    # The one who keeps to the rules, and to four of them at once.
    'rules': [
        (dot(10, 17, 7) + dot(10, 17, 3), 'm'),
        ('M23 17h36a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H42.500A20 20 0 1 1 23 17z', 'r'),
        ('M51 17h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8z', 'c'),
        ('M28 17h12l-5 9h-7z', 'k'),
        (dot(23, 38, 9.5), 'k'),
        (dot(24.5, 40, 5), 'y', 0.7),
    ],
    # So many stickers that the table is gone.
    'combo': [
        ('M20 6l15 1.500L43 21l-8 14-16 1L10 22z', 'g'),
        ('M44 20a15 15 0 1 1 0 30 15 15 0 0 1 0-30z', 'y'),
        (dot(41, 31, 2, 3), 'k', 0.4),
        (dot(51, 31, 2, 3), 'k', 0.4),
        ('M39 38h14c0 4-3 7-7 7s-7-3-7-7z', 'k', 0.5),
        ('M22 60C2 47 4 30 14 30c4 0 7 2 8 6 1-4 4-6 8-6 10 0 12 17-8 30z', 'r'),
    ],
    # Eight slices, and none is left.
    'crowd': [
        (dot(32, 32, 27), 'o'),
        (dot(32, 32, 21.5), 'y'),
        line('M32 10.500v43M10.500 32h43M16.800 16.800l30.400 30.400M47.200 16.800L16.800 47.200', 0.8),
        *[(dot(32 + cos(a) * 14, 32 + sin(a) * 14, 3.7), 'r', 0.55) for a in [pi / 8 + k * pi / 4 for k in range(8)]],
    ],
    'company': [
        ('M42 14a17 17 0 1 1 0 34 17 17 0 0 1 0-34z', 'y'),
        (dot(41, 27, 2.1, 3.2), 'k', 0.4),
        (dot(51, 27, 2.1, 3.2), 'k', 0.4),
        ('M38 35h16c0 5-3 8-8 8s-8-3-8-8z', 'k', 0.5),
        ('M20 17a17 17 0 1 1 0 34 17 17 0 0 1 0-34z', 'b'),
        (dot(14, 31, 2.1, 3.2), 'c', 0.4),
        (dot(24, 31, 2.1, 3.2), 'c', 0.4),
        ('M11 38h16c0 5-3 8-8 8s-8-3-8-8z', 'c', 0.5),
    ],
    'rival': [
        ('M58 4l-3 11L25 45l-7-7L48 8z', 'c'),
        ('M12 36l16 16-4 4L8 40z', 'b'),
        ('M15 45l5 5-9 9-5-5z', 'k'),
        ('M6 4l3 11 30 30 7-7L16 8z', 'c'),
        ('M52 36L36 52l4 4 16-16z', 'b'),
        ('M49 45l-5 5 9 9 5-5z', 'k'),
    ],
    # The light is on, and the door stands open.
    'host': [
        (box(43, 8, 8, 16), 'k'),
        ('M12 28h40v31H12z', 'b'),
        ('M32 5l28 23-4.500 5.500L32 14 8.500 33.500 4 28z', 'r'),
        (box(26, 35, 14, 24), 'y'),
        ('M26 35l-9 4v22l9-2z', 'c', 0.7),
    ],
    'artist': [
        ('M29 10c17 0 29 9 29 22 0 7-5 11-11 11h-6c-5 0-7 3-5 7 2 5-1 8-7 8C14 58 4 48 4 34S14 10 29 10z', 'c'),
        (dot(16, 38, 5), 'r', 0.7),
        (dot(18, 24, 5), 'y', 0.7),
        (dot(32, 18.5, 5), 'g', 0.7),
        (dot(46, 25, 5), 'b', 0.7),
        ('M58 2l4 3.500L40 33l-4.500-4z', 'k'),
        ('M35.500 29l4.500 4c0 6-4 9-12 10 3-3 2-5 2.500-8 .500-3 2.500-5 5-6z', 'r'),
    ],
    'actions': [
        ('M37 3L9 35h16l-7 26 37-37H37l9-21z', 'g'),
        ('M36 9L18 31h13l-4 15 18-18H31z', 'y', 0.7),
    ],
    'stack': [
        ('M32 4l24 8v20c0 14-9 23-24 29C17 55 8 46 8 32V12z', 'g'),
        ('M32 11l17.500 6v15c0 10-6 16.500-17.500 21.500C20.500 48.500 14.500 42 14.500 32V17z', 'c'),
        ('M27.500 20h9v8h8v9h-8v8h-9v-8h-8v-9h8z', 'y'),
    ],
    # He sees what is up the sleeve.
    'detector': [
        ('M40 44l5-5 15 14a5 5 0 0 1-7 7z', 'k'),
        (dot(26, 27, 23), 'm'),
        (dot(26, 27, 18), 'g'),
        ('M10 27c4-7 9-10.500 16-10.500S38 20 42 27c-4 7-9 10.500-16 10.500S14 34 10 27z', 'c'),
        (dot(26, 27, 7), 'k'),
        (dot(23.5, 24.5, 2.2), 'c', 0.4),
    ],
    'jump': [
        ('M26 2h12v7H26z', 'm'),
        ('M47 9l6 5-5 6-6-5z', 'm'),
        (dot(32, 36, 25), 'g'),
        (dot(32, 36, 18.5), 'c'),
        ('M32 36V20a16 16 0 0 1 13.900 24z', 'y', 0.7),
        (dot(32, 36, 3), 'k', 0.6),
    ],
    # Nobody saw where that seven came from.
    'thief': [
        ('M33 2l18 6-9 28-18-6z', 'c'),
        ('M34 9l11 3.600-1 3.200-7 7.500-3-1 5.500-6.500-6.500-2.200z', 'r', 0.5),
        ('M14 28h36l-4 27H18z', 'k'),
        ('M15.500 39h33l-1.200 8H16.700z', 'g', 0.8),
        ('M4 53h56c0 5-5 8-11 8H15C9 61 4 58 4 53z', 'k'),
    ],
    # A fire in an iron bowl, with a stone set into the bowl.
    'vatra': [
        ('M17 48l5 3-5 11h-6zM47 48l-5 3 5 11h6z', 'm'),
        ('M35 2c2 8 15 13 15 27 0 8-4 13-9 15H22c-5-2-8-7-8-13 0-7 4-11 7-15 0 4 1 7 4 8 3-8 4-14 10-22z', 'o'),
        ('M34 17c2 5 8 9 8 17 0 5-3 9-8 10h-5c-4-1-7-4-7-9 0-4 2-7 4-9 1 2 2 3 3 3 2-4 3-7 5-12z', 'y', 0.8),
        ('M9 42h46c-1 9-10 16-23 16C19 58 10 51 9 42z', 'k'),
        (box(5, 37, 54, 7, 2.5), 'm'),
        (dot(32, 50, 4.6, 5.2), 'g', 0.8),
    ],
}
