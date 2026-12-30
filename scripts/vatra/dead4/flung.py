"""The anchor of the drowned and all of its chain, while they are in the air: his own body has only four pieces of it. animation/breeds/flung.ts says where each
piece is. One picture for all the links, and one joint for each piece."""
from common import *
from drowned import PIECE, WORN, anchor

# The same names in the same order as LINKS in animation/breeds/flung.ts.
LINKS = [f's{i + 1}' for i in range(16)] + [f'l{i + 1}{k}' for i in range(3) for k in 'abcd']
N = 4
EACH = PIECE / N
R_, THICK = 0.0290 * 0.80, 0.0088


def linked(d):
    """A chain on a flat strip: every other link is seen from its face and the ones between from their edge. A second strip stands across it, one link on."""
    plate(**WORN, roll=0)(d)
    z, x = np.mod(d.t + EACH / 2, 2 * EACH) - EACH / 2, np.abs(d.s - d.wide / 2)
    long = EACH * 0.5 + THICK * 1.1
    # The link from its face has its middle at 0, that from its edge at EACH.
    a = np.stack([np.hypot(x / R_, q / long) for q in (z, z - 2 * EACH)], -1).min(-1)
    face = np.abs(a - 1) * (R_ + 0.25 * (long - R_))
    edge = np.maximum(x, np.abs(z - EACH) - long)
    k = np.minimum(face, edge)
    d.h += np.sqrt(np.clip(1 - (k / THICK) ** 2, 0, 1)) * 0.0045
    d.alpha = np.minimum(d.alpha, step(THICK * 0.98, THICK * 0.80, k)).astype(np.float32)


def flung():
    f = Figure('flung', 512, (6400, 1500), seed=139, pose=dict(pose=dict(more={
        't5': hung(None, 0, 0, 1.2), **{n: hung(None, 2.0 + 0.6 * i, 0, 1.2) for i, n in enumerate(LINKS)}})))
    f.quality, f.small = (76, 74, 68), 256
    w = R_ + THICK * 1.25
    copies = [m for _ in LINKS for m in (np.eye(4), at(0, 0, -EACH, spun(0, 0, 90)))]
    f.add('s1', lambda u, v: np.stack([lerp(-w, w, u), 0 * u, -PIECE * v], -1), linked, face=(0, -1, 0), copies=copies, share=1.2, fine=0.05, name='strips')
    a = np.linspace(0, 2 * PI, 11)
    ring = swept(np.stack([R_ * np.sin(a), 0 * a, (EACH * 0.5 + THICK * 1.1) * np.cos(a)], -1), THICK, up=(0, 1, 0))
    f.add('s1', ring, plate(**WORN, roll=0), closed=True, copies=[at(0, 0, -EACH * (i + 0.5), spun(0, 0, 90 * (i % 2) + 8)) for _ in LINKS for i in range(N)], share=1.0, fine=0.20, small=True)
    anchor(f, 't5')

    mesh = f._mesh

    def spread(tol, coarse, joints):
        """Every copy of a link belongs to a joint of its own."""
        joints += [n for n in LINKS if n not in joints]
        rec, tri = mesh(tol, coarse, joints)
        of = [LINKS[k // 2] for k in range(2 * len(LINKS))] + ([] if coarse else [LINKS[k // N] for k in range(N * len(LINKS))])
        mine = [r for r in rec if r['j'] == 's1']
        assert len(mine) == len(of), (len(mine), len(of))
        for r, j in zip(mine, of):
            r['j'] = j
        return rec, tri
    f._mesh = spread
    return f
