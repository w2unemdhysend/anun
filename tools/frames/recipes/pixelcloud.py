"""A small cloud that has moved in above the picture, in true pixels: rain below it, a rainbow end behind."""
C = {'k': '#2a2350', 'W': '#ffffff', 'w': '#e6ecff', 'c': '#b9c6f2', 'v': '#8a94d6', 'p': '#ff9ac0', 'e': '#2a2350',
     'r': '#ff6f7d', 'o': '#ffb35a', 'y': '#ffe978', 'g': '#7fe39a', 'b': '#6db8ff', 'l': '#a78bff', 's': '#8fdcff', 'S': '#3f8fe6'}

CLOUD = [
    '............kkkkkk....................',
    '..........kkWWWWWWkk....kkkk..........',
    '.........kWWWWWWWWWWk.kkWWWWkk........',
    '........kWWWWWWWWWWWWkWWWWWWWWk.......',
    '...kkkk.kWWWWWWWWWWWWWWWWWWWWWWkkkk...',
    '..kWWWWkWWWWWWWWWWWWWWWWWWWWWWWWWWWkk.',
    '.kWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWk',
    'kWWWWWWWWWkkWWWWWWWWWWWkkWWWWWWWWWWWwk',
    'kWWWWWWWWWkkWWWWWWWWWWWkkWWWWWWWWWWwwk',
    'kWWWWWWppWWWWWWkWWkWWWWWWWppWWWWWWwwck',
    'kwWWWWWppWWWWWWWkkWWWWWWWWppWWWWWwwwck',
    'kwwWWWWWWWWWWWWWWWWWWWWWWWWWWWWWwwwcck',
    '.kwwwwWWWWWwwwWWWWWWWwwwwWWWwwwwwcccck',
    '.kcccwwwwwwwcccwwwwwccccwwwwwcccccccvk',
    '..kkvccccccccvvvcccccvvvccccccvvvvvkk.',
    '....kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk...',
]
PUFF = [
    '.....kkkk.......',
    '...kkWWWWkkkk...',
    '..kWWWWWWWWWWk..',
    '.kWWWWWWWWWWWwk.',
    'kwWWWWWWWWWwwwck',
    'kcwwwWWwwwwcccck',
    '.kkccccccccvvkk.',
    '...kkkkkkkkkk...',
]
DROP = ['.k..', 'ksk.', 'ksSk', 'ksSk', '.kk.']


def paint(p):
    import math

    import paint as P

    # The rainbow is built from rings round one middle, cell by cell.
    BANDS = 'krrooyyggbbllk'
    bow = [['.'] * 64 for _ in range(64)]
    for j in range(48):
        for i in range(37, 64):
            at = int(24.5 - math.hypot(i + 0.5 - 37, j + 0.5 - 29))
            if 0 <= at < len(BANDS):
                bow[j][i] = BANDS[at]
    p.lay(P.pixels([([''.join(r) for r in bow], C, 0, 0), (PUFF, C, 45, 43)]), 'back')
    p.quality = None
    p.move(P.pixels([(CLOUD, C, 7, 3)]), 'bob', tag='cloud', pivot=(0, 55), dur='1.6s', far='0.8cqh', turn='0deg')
    cells = []
    for f in range(4):
        # Every drop falls four cells between two pictures and starts again from the cloud.
        art = []
        for x, top, bottom, late in ((10, 20, 46, 0), (5, 23, 55, 9), (14, 21, 41, 14), (1, 26, 50, 5)):
            span = bottom - top
            y = top + (late + f * span // 4) % span
            art.append((DROP, C, x, y))
        cells.append(P.pixels(art))
    p.move(cells, 'strip', tag='rain', dur='0.8s', cells=4)
