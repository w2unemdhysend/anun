"""
Turns takes of a motion model into the small table of strides in src/games/vatra/animation/motion.ts.

    python -X utf8 -I scripts/vatra/motion/gaits.py <folder with ..._loco_none and the others> [--list]

The takes were generated with NVIDIA Kimodo (its text encoder is Meta Llama 3), they are no recordings of a person. Of each gait the
best of several takes is chosen: whole strides, laid over each other from one touch of the right foot to the next, and what they have
in common is kept as a few waves (so it loops by itself and has no corners). A sound walker is made the same on both sides.

In the space of a pose (stage/posing.ts): x is to the left of the figure, -y is where it looks, z is up.
"""
import glob, json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../src/games/vatra/animation/motion.ts'))
FPS = 30
# Lengths of the leg of a man in skeleton.ts, and how high an ankle stands.
LEG = 0.91
WAVES = 5
# name: (takes, both sides alike)
GAITS = {
    'walk': ('*_loco_none/walk_f_*.npz', True),
    'jog': ('*_loco_none/jog_f_*.npz', True),
    'sprint': ('*_loco_none/sprint_*.npz', True),
    'lightJog': ('*_loco_light/jog_f_*.npz', True),
    'lightSprint': ('*_loco_light/sprint_*.npz', True),
    'heavyWalk': ('*_loco_heavy/walk_f_*.npz', True),
    'heavyJog': ('*_loco_heavy/jog_f_*.npz', True),
    'heavySprint': ('*_loco_heavy/sprint_*.npz', True),
    'back': ('*_loco_none/walk_b_*.npz', True),
    'backJog': ('*_loco_none/jog_b_*.npz', True),
    'limp': ('*_motion_mm/*_mm_none_limp/walk_f_0*.npz', False),
    'shamble': ('*_motion_mm/*_mm_undead_shamble/shamble_f_0*.npz', False),
    'lurch': ('*_motion_mm/*_mm_undead_shamble/shamble_f_06.npz', False),
    'tired': ('*_motion_mm/*_mm_heavy_tired/walk_f_0*.npz', True),
    'prowl': ('*_motion_mm/*_mm_none_crouch/quick_f_0*.npz', True),
}
# What is kept of each moment, and in which steps: millimetres and tenths of a degree.
BODY = ['lift', 'swayx', 'swayy', 'hipx', 'hipy', 'hipz', 'chestx', 'chesty', 'chestz', 'headx', 'heady', 'headz',
        'rx', 'ry', 'rz', 'rex', 'rey', 'rez', 'lx', 'ly', 'lz', 'lex', 'ley', 'lez']
FEET = ['ra', 'rs', 'rh', 'rt', 'la', 'ls', 'lh', 'lt']
C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)


def euler(m):
    """Of Rz Ry Rx, in degrees."""
    return np.degrees(np.stack([np.arctan2(m[:, 2, 1], m[:, 2, 2]), np.arcsin(np.clip(-m[:, 2, 0], -1, 1)), np.arctan2(m[:, 1, 0], m[:, 0, 0])], 1))


def smooth(x):
    return np.convolve(np.pad(x, 1, mode='edge'), [0.25, 0.5, 0.25], 'valid')


class Take:
    def __init__(self, path, ix, rest):
        z = np.load(path, allow_pickle=False)
        P, G = z['posed_joints'].astype(float), z['global_rot_mats'].astype(float)
        self.name = os.path.relpath(path, ROOT).replace('\\', '/')
        # So that it goes straight ahead.
        way = P[-1, ix['Hips']] - P[0, ix['Hips']]
        self.back = way[2] < 0
        a = np.arctan2(way[0], way[2]) - (np.pi if self.back else 0)
        r = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])
        P, G = P @ r.T, r @ G
        P = P @ C.T
        G = C @ G @ C.T
        self.T = len(P)
        self.speed = float(np.hypot(*(way[[0, 2]]))) / (self.T - 1) * FPS
        g = lambda n: G[:, ix[n]] @ rest[n].T
        hips, chest, head = g('Hips'), g('Chest'), g('Head')
        h = P[:, ix['Hips']]
        leg = np.mean([np.linalg.norm(P[0, ix[s + 'Leg']] - P[0, ix[s + 'Shin']]) + np.linalg.norm(P[0, ix[s + 'Shin']] - P[0, ix[s + 'Foot']]) for s in ('Left', 'Right')])
        self.k = k = LEG / leg
        self.speed *= np.sqrt(k)
        t = np.arange(self.T)
        ch = {}
        ch['lift'] = (h[:, 2] - rest['height']) * k
        ch['swayx'] = (h[:, 0] - np.polyval(np.polyfit(t, h[:, 0], 1), t)) * k
        ch['swayy'] = (h[:, 1] - np.polyval(np.polyfit(t, h[:, 1], 1), t)) * k
        for n, m in (('hip', hips), ('chest', np.swapaxes(hips, 1, 2) @ chest), ('head', np.swapaxes(chest, 1, 2) @ head)):
            e = euler(m)
            for i, x in enumerate('xyz'):
                ch[n + x] = e[:, i]
        for s, side in (('r', 'Right'), ('l', 'Left')):
            top, elbow, hand = P[:, ix[side + 'Arm']], P[:, ix[side + 'ForeArm']], P[:, ix[side + 'Hand']]
            rel = np.einsum('tji,tj->ti', chest, hand - top)
            up = np.einsum('tji,tj->ti', chest, elbow - (top + hand) / 2)
            up /= np.linalg.norm(up, axis=1, keepdims=True) + 1e-9
            for i, x in enumerate('xyz'):
                ch[s + x] = rel[:, i]
                ch[s + 'e' + x] = up[:, i]
            foot, ball = P[:, ix[side + 'Foot']], P[:, ix[side + 'ToeBase']]
            ch[s + 'a'] = -(foot[:, 1] - h[:, 1]) * k * (-1 if self.back else 1)
            ch[s + 's'] = (foot[:, 0] - h[:, 0]) * k
            ch[s + 'h'] = (foot[:, 2] - rest['ankle']) * k
            ch[s + 't'] = euler(g(side + 'Foot'))[:, 0]
            ch[s + 'ball'] = ball[:, 2] - rest['ball']
            ch[s + 'ballv'] = np.gradient(-(ball[:, 1] - h[:, 1])) * FPS
        self.ch = ch

    def touches(self, s):
        """When a foot comes down: its ball is low and begins to go back under the body with the speed of the ground."""
        way = -1 if self.back else 1
        low, v = self.ch[s + 'ball'], self.ch[s + 'ballv'] * way
        on = (low < 0.045) & (v < -0.55 * self.speed)
        at, share = [], []
        i = 1
        while i < self.T:
            if on[i] and not on[i - 1]:
                e = i
                while e < self.T and on[e]:
                    e += 1
                if e - i >= 2:
                    # Between two pictures: where the speed crosses the line.
                    a, b = v[i - 1] + 0.55 * self.speed, v[i] + 0.55 * self.speed
                    at.append(i - 1 + (a / (a - b) if a > 0 > b else 0.5))
                    share.append(e - at[-1] - 0.5)
                i = e
            i += 1
        return np.array(at), np.array(share)

    def fit(self, alike):
        at, share = self.touches('r')
        lt, lshare = self.touches('l')
        if len(at) < 3 or len(lt) < 2:
            return None
        gaps = np.diff(at)
        period = np.median(gaps)
        if (abs(gaps - period) > 0.28 * period).any():
            keep = [i for i, g in enumerate(gaps) if abs(g - period) <= 0.28 * period]
            if len(keep) < 2:
                return None
        phase = np.full(self.T, np.nan)
        for i in range(len(gaps)):
            if abs(gaps[i] - period) > 0.28 * period:
                continue
            q = np.arange(int(np.ceil(at[i])), int(np.floor(at[i + 1])) + 1)
            phase[q] = (q - at[i]) / gaps[i]
        ok = ~np.isnan(phase)
        ok[:6] = ok[-6:] = False
        if ok.sum() < 24:
            return None
        x = phase[ok]
        other = [((q - at[at <= q].max()) / period) % 1 for q in lt if (at <= q).any()]
        stands = float(np.median(np.concatenate([share, lshare])) / period)
        coef, bad = {}, 0
        for n in BODY + FEET:
            y = self.ch[n][ok]
            xs, ys = x, y
            if alike:
                m, sign = mirror(n)
                xs, ys = np.concatenate([x, x + 0.5]), np.concatenate([y, self.ch[m][ok] * sign])
            A = basis(xs)
            c = np.linalg.solve(A.T @ A + np.diag([0] + [0.02 * k ** 2 for k in range(1, WAVES + 1) for _ in 'cs']), A.T @ ys)
            coef[n] = c
            rest = ys - A @ c
            if n in ('lift', 'ra', 'la', 'rh', 'lh'):
                bad += float(rest.std())
        return {'take': self.name, 'coef': coef, 'speed': self.speed, 'stride': self.speed * period / FPS, 'stands': stands, 'other': float(np.median(other)), 'bad': bad + 0.02 * float(np.std(gaps)), 'strides': len(gaps)}


def basis(x):
    return np.stack([np.ones_like(x)] + [f(2 * np.pi * k * x) for k in range(1, WAVES + 1) for f in (np.cos, np.sin)], 1)


def mirror(n):
    if n in ('lift', 'swayy', 'hipx', 'chestx', 'headx'):
        return n, 1
    if n in ('swayx', 'hipy', 'hipz', 'chesty', 'chestz', 'heady', 'headz'):
        return n, -1
    m = ('l' if n[0] == 'r' else 'r') + n[1:]
    return m, -1 if n[1:] in ('x', 'ex', 's') else 1


def main():
    names = json.load(open(glob.glob(ROOT + '/*_loco_none/soma77_joints.json')[0], encoding='utf-8'))['joint_names']
    ix = {n: i for i, n in enumerate(names)}
    # How each joint is turned in somebody who only stands there. Of the turns only the bow counts: the idle takes look aside.
    rest, heights, ankles, balls, turns = {}, [], [], [], {n: [] for n in ('Hips', 'Chest', 'Head', 'LeftFoot', 'RightFoot')}
    for p in sorted(glob.glob(ROOT + '/*_loco_none/idle_0*.npz')):
        z = np.load(p, allow_pickle=False)
        P, G = z['posed_joints'], z['global_rot_mats'].astype(float)
        for s in ('Left', 'Right'):
            ankles.append(P[:, ix[s + 'Foot'], 1].min())
            balls.append(P[:, ix[s + 'ToeBase'], 1].min())
        for n in turns:
            turns[n].append(np.median(euler(C @ G[:, ix[n]] @ C.T)[:, 0]))
        heights.append(P[:, ix['Hips'], 1].max())
    for n, v in turns.items():
        a = np.radians(np.median(v))
        rest[n] = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    rest['height'], rest['ankle'], rest['ball'] = float(np.median(heights)), float(np.median(ankles)), float(np.median(balls))
    print('stands', round(rest['height'], 3), 'ankle', round(rest['ankle'], 3), {n: round(float(np.median(v)), 1) for n, v in turns.items()})
    lines = []
    for name, (takes, alike) in GAITS.items():
        best = None
        for p in sorted(glob.glob(ROOT + '/' + takes)):
            q = Take(p, ix, rest).fit(alike)
            if q and '--list' in sys.argv:
                print('   ', os.path.basename(p), 'bad', round(q['bad'], 3), 'v', round(q['speed'], 2), 'stride', round(q['stride'], 2), 'stands', round(q['stands'], 2), 'left', round(q['other'], 2), 'of', q['strides'])
            if q and (not best or q['bad'] < best['bad']):
                best = q
        if not best:
            print(name, 'NOTHING')
            continue
        print(f"{name:12} {best['take']:62} v {best['speed']:.2f} stride {best['stride']:.2f} stands {best['stands']:.2f} left {best['other']:.2f} bad {best['bad']:.3f}")
        nums = []
        for n in BODY + FEET:
            unit = 10 if n[:3] in ('hip', 'che', 'hea') or n in ('rt', 'lt') else 1000
            nums += [int(round(v * unit)) for v in best['coef'][n]]
        lines.append(f"  {name}: {{ speed: {best['speed']:.2f}, stride: {best['stride']:.2f}, stands: {best['stands']:.3f}, other: {0.5 if alike else round(best['other'], 3)}, waves: '{' '.join(map(str, nums))}' }},")
    if '--dry' in sys.argv:
        return
    text = '''/**
 * Written by scripts/vatra/motion/gaits.py, not by hand. How people move while they walk and run: of each number of a pose the middle and five waves
 * (cosine, sine) over one stride, which begins when the right foot comes down. The movement was generated with NVIDIA Kimodo. Built with Meta Llama 3.
 */
export interface Waves {
  /** Metres a second, metres, and which part of the stride a foot stands. */
  speed: number;
  stride: number;
  stands: number;
  /** When the left foot comes down. */
  other: number;
  waves: string;
}
export const WAVES = ''' + str(WAVES) + ''';
/** What the numbers are, in this order: metres in thousandths, degrees in tenths. */
export const CHANNELS = [''' + ', '.join(f"'{n}'" for n in BODY + FEET) + '''] as const;
export const MOTION = {
''' + '\n'.join(lines) + '''
} as const satisfies Record<string, Waves>;
'''
    open(OUT, 'w', encoding='utf-8', newline='\n').write(text)
    print(OUT, len(text), 'bytes')


ROOT = sys.argv[1].rstrip('/\\')
main()
