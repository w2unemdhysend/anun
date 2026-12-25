"""An arcade in true pixels: a joystick below, a visitor above, coins between them."""
INK, NAVY, BLUE, SKY = '#1a1033', '#2c2a6b', '#3f5fd0', '#7cc4ff'
RED, ROSE, WINE = '#e8324a', '#ff8a8a', '#8f1a4a'
GOLD, SUN, RUST = '#ffb52e', '#fff08a', '#b8552a'
MINT, LEAF, DEEP = '#7dffb0', '#2fc47a', '#14726a'
WHITE = '#fff6e8'
C = {'k': INK, 'n': NAVY, 'b': BLUE, 's': SKY, 'r': RED, 'o': ROSE, 'w': WINE, 'g': GOLD, 'y': SUN, 't': RUST, 'm': MINT, 'l': LEAF, 'd': DEEP, 'W': WHITE}

STICK = [
    '.....kkkkkk.....',
    '...kkrrrrrrkk...',
    '..krroorrrrrwk..',
    '..kroWorrrrrwk..',
    '.krrooorrrrrrwk.',
    '.krrrrrrrrrrrwk.',
    '.krrrrrrrrrrwwk.',
    '..krrrrrrrrwwk..',
    '..kkrrrrrwwwkk..',
    '....kkwwwwkk....',
    '......kkkk......',
    '......kWsk......',
    '......kWsk......',
    '......kWsk......',
    '......kWsk......',
]
BASE = [
    '..kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk..',
    '.kssssssssssssssssssssssssssssssssssssk.',
    'ksbbbbbkkkkkkbbbbbbbbbbbbbbbbbbbbbbbbbbk',
    'ksbbbbknnnnnnkbbbbbbbkkkkbbbbbbkkkkbbbnk',
    'ksbbbbbkkkkkkbbbbbbbkyyggkbbbbkmmllkbbnk',
    'ksbbbbbbbbbbbbbbbbbbkygggkbbbbkmlllkbbnk',
    'ksbbbbbbbbbbbbbbbbbbkgggtkbbbbklllddkbnk',
    'kbbbbbbbbbbbbbbbbbbbbkkkkbbbbbbkkkkbbbnk',
    'knnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnk',
    'knnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnk',
    '.kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.',
]
# One eye, a lamp on its head, a skirt instead of legs.
VISITOR = [[
    '.......kk.......',
    '......kygk......',
    '......kggk......',
    '.......kk.......',
    '....kkkkkkkk....',
    '...kmmmmmmmmk...',
    '..kmmmWWWWmmmk..',
    '.kmmmWWWWWWmmlk.',
    '.kmmWWWkkWWWmlk.',
    '.kmmWWkWkkWWmlk.',
    '.kmmWWkkkkWWmlk.',
    '.kmmmWWkkWWmllk.',
    '.kmmmmWWWWmlllk.',
    '.kmmmmmmmmllldk.',
    '.kmmlkmmllkldk..',
    '..kk..kkkk.kk...',
], [
    '.......kk.......',
    '......kWyk......',
    '......kyyk......',
    '.......kk.......',
    '....kkkkkkkk....',
    '...kmmmmmmmmk...',
    '..kmmmmmmmmmmk..',
    '.kmmmmmmmmmmmlk.',
    '.kmmmmmmmmmmmlk.',
    '.kmmkkkkkkkkmlk.',
    '.kmmmkkkkkkmmlk.',
    '.kmmmmmmmmmmllk.',
    '.kmmmmmmmmmlllk.',
    '.kmmmmmmmmllldk.',
    '..kdkllkkmllkdk.',
    '...kk.kkkk..kk..',
]]
COIN = [[
    '..kkkkk..',
    '.kyyyygk.',
    'kyygggggk',
    'kygyggtgk',
    'kygyggtgk',
    'kygyggtgk',
    'kggggggtk',
    '.kggggtk.',
    '..kkkkk..',
], [
    '...kkk...',
    '..kyygk..',
    '..kygtk..',
    '..kygtk..',
    '..kygtk..',
    '..kygtk..',
    '..kygtk..',
    '..kggtk..',
    '...kkk...',
]]
STAR = ['...k...', '..kyk..', '.kkykk.', 'kyyWyyk', '.kkykk.', '..kyk..', '...k...']


def paint(p):
    import paint as P

    still = [(BASE, C, 3, 50), (STICK, C, 4, 37)]
    p.lay(P.pixels(still), shadow=0)
    p.quality = None
    cells = []
    for i in range(4):
        a = int(i == 3)
        cells.append(P.pixels([
            (VISITOR[a], C, 44, 3 + i % 2), (COIN[(i + 1) % 2], C, 52, 24), (COIN[i % 2], C, 52, 35),
            *([(STAR, C, 4, 23)] if i == 0 else []), *([(STAR, C, 30, 4)] if i == 2 else []),
        ]))
    p.move(cells, 'strip', tag='play', dur='1.6s', cells=4)
