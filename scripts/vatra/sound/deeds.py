"""The second half of the recorded sounds: climbing, kicking and diving, walls that fall apart, chains, what one finds and puts on, and the weather.

The tools and the measure of loudness are those of recipes.py.
"""
import numpy as np

from craft import SR, fade, highpass, load, lowpass, pitch
from recipes import Sound, air, bed, bits, cut, even, k, lay, middle, part, shape, strip, takes, thump, trim


def crumbs():
    """Small stones and dirt that come loose."""
    return shape(takes("dirtfall", lo=0.2, hi=2.2) + takes("stones", hi=1.5), hp=350, lp=7500, long=0.6)


def rings():
    """Many small rings that hang together."""
    big = shape(takes("chaindrop", lo=0.3, hi=1.3), hp=1100, lp=9000, rate=1.25, long=0.5)
    small = shape(takes("chainrattle", which=(9, 11, 13, 15, 16), lo=0.1), hp=1500, lp=9000, rate=1.15, long=0.5)
    return big, small


def moves():
    big, med, _ = air()
    glove = bits("glove", 8, hi=0.3, long=0.2)
    scrape = shape(middle(takes("r_scrape", lo=0.2, hi=1.2), 8), hp=250, lp=5000, long=0.4)
    wear = shape(takes("jacket", lo=0.06, hi=0.9)[:8], hp=200, lp=6000, long=0.45)
    flap = shape(middle(takes("flag", lo=0.06, hi=0.6), 14), hp=140, lp=5000, long=0.3)
    climb = shape(takes("climb", which=(8, 13, 14, 15, 18, 19, 22), lo=0.3, hi=3), hp=200, lp=6500, long=0.6)
    t = thump(170)
    deep = shape(k("impactsoft_heavy"), rate=0.6, lp=300, long=0.6)
    huge = shape([load("bt_big_thump"), load("bt_good_thunk")], rate=0.5, lp=500, long=0.6)
    boot = shape(takes("r_heavy", hi=1), hp=90, long=0.3)
    slab = shape(k("impactmining"), hp=80, lp=5500, rate=0.85, long=0.3)
    plank = k("impactplank_medium") + k("impactwood_heavy")
    board = shape(takes("boardhits", hi=0.8), hp=70, rate=0.85, long=0.35)
    tank = shape(takes("barrelmetal", which=range(1, 10), hi=1), hp=70, long=0.6)
    sheet = shape(takes("r_metalstair", lo=0.05, hi=0.8), hp=150, long=0.35)
    rubble = shape(takes("stonefall", hi=4), hp=70, long=1.1)
    roll = shape([part("rocksfall", 11.86, 14), part("rocksfall", 19.3, 21.5), part("boulders", 6.9, 9.4)], hp=80, lp=7000, long=1.5)
    small = crumbs()
    mail, fine = rings()
    belt = [even(trim(load(f"kr_{n}"))) for n in ("belthandle1", "belthandle2", "clothbelt", "clothbelt2", "handlesmallleather", "handlesmallleather2")]
    iron = shape(takes("helmet", lo=0.04, hi=0.7), hp=300, lp=7000, long=0.3)
    plate = shape(k("impactplate_medium") + k("impactplate_light"), hp=200, lp=7000, long=0.35)
    latch = [even(trim(load(f"kr_{n}"))) for n in ("metallatch", "metalclick")]
    wool = shape([trim(load(f"kr_cloth{i}")) for i in range(1, 5)], hp=180, bell=(2500, 4, 0.6))
    skin = shape(middle([*takes("r_bridle", lo=0.06, hi=0.8), *takes("r_saddle", lo=0.06, hi=0.8)], 8), hp=180, lp=5200, long=0.4)
    dive = shape(big, hp=110, lp=5200, rate=0.8, long=0.5)
    return {
        # Both hands on an edge, and the sleeve that comes after them.
        "grab": Sound([cut(lay((glove[i], 0), (glove[i + 3], -3, 0.07), (scrape[i], -7, 0.05), (wear[i], -9, 0.03)), 0.42) for i in range(4)], -28, tail=0.12),
        # Chest and knees over it, and what crumbles away under them.
        "haul": Sound([cut(lay((scrape[i + 3], 0), (climb[i], -2), (wear[i + 3], -4, 0.1), (small[i], -11, 0.12)), 0.55) for i in range(5)], -31, tail=0.16, head=0.02),
        "boot-stone": Sound([cut(lay((boot[i], 0), (slab[i % 5], -4), (t[i], -4), (scrape[i], -12, 0.03)), 0.34) for i in range(5)], -26, tail=0.1),
        "boot-wood": Sound([cut(lay((board[i], 0), (plank[i], -3), (boot[i], -5), (t[i], -6)), 0.38) for i in range(4)], -26, tail=0.12),
        "boot-metal": Sound([cut(lay((tank[i], 0), (sheet[i], -5), (boot[i], -4), (t[i], -6)), 0.55) for i in range(4)], -27, tail=0.2),
        "crumbs": Sound([cut(w, 0.6) for w in small[:5]], -35, tail=0.2),
        "dash": Sound([cut(lay((dive[i], 0), (med[i * 2], -4, 0.02), (flap[i], -8, 0.05), (flap[i + 5], -11, 0.16)), 0.45) for i in range(5)], -28, tail=0.14, head=0.012),
        # A whole body with all its iron comes down on stone: the ground answers first, then everything falls that was loose.
        "quake": Sound([cut(lay((deep[i], 0), (huge[i % 2], -2), (slab[i], -6), (rubble[i], -7, 0.03), (roll[i], -10, 0.12), (small[i], -16, 0.4)), 1.6) for i in range(3)], -18.5, tail=0.5),
        "mail-step": Sound([cut(lay((mail[i], 0), (skin[i], -5), (fine[i % 5], -8, 0.03)), 0.24) for i in range(8)], -37.5, tail=0.07),
        "mail-move": Sound([cut(lay((mail[i + 4], 0), (fine[i % 5], -4, 0.06), (skin[i], -5), (mail[i + 9], -6, 0.18)), 0.6) for i in range(6)], -33, tail=0.1),
        # Taken from the ground and put on: what it is made of, and a strap or a buckle at the end.
        "wear-plate": Sound([cut(lay((plate[i], 0), (iron[i], -3, 0.09), (belt[i], -5, 0.22), (plate[i + 4], -4, 0.4), (latch[i % 2], -5, 0.62)), 0.9) for i in range(3)], -28, tail=0.15),
        "wear-mail": Sound([cut(lay((mail[i], 0), (mail[i + 6], -2, 0.14), (skin[i], -4, 0.1), (mail[i + 11], -5, 0.36), (latch[i % 2], -8, 0.6)), 0.9) for i in range(3)], -30, tail=0.15),
        "wear-leather": Sound([cut(lay((belt[i + 2], 0), (skin[i], -2, 0.12), (skin[i + 3], -3, 0.32), (belt[i], -4, 0.5)), 0.85) for i in range(3)], -30, tail=0.12),
        "wear-cloth": Sound([cut(lay((wool[i], 0), (flap[i], -3, 0.1), (wool[i + 1], -3, 0.26), (flap[i + 4], -6, 0.42), (belt[i + 2], -8, 0.55)), 0.85) for i in range(3)], -30, tail=0.12),
    }


def place():
    rubble = shape(takes("stonefall", hi=4), hp=60, long=1.2)
    fall = shape([part("rocksfall", 11.9, 15.2), part("rocksfall", 20.6, 24), part("rocksfall", 24.5, 27.8)], hp=70, lp=8000, long=2.4)
    rocks = shape([part("boulders", 6.9, 9.6), part("boulders", 12.7, 15.6), part("boulders", 22.3, 25.4)], hp=45, lp=5000, long=2.0)
    brick = shape(takes("brick", hi=0.9), hp=100, long=0.45)
    t = shape(k("impactsoft_heavy"), rate=0.6, lp=300, long=0.6)
    small = crumbs()
    chain = shape(takes("chaindrop", lo=0.5, hi=1.4), hp=180, long=1.0)
    snap = shape([load("bt_snap")] + takes("metalhits", hi=1.5)[:3], hp=400, rate=1.15, long=0.25)
    clang = shape([load(f"clang{i}") for i in range(1, 6)], hp=250, rate=1.2, long=0.4)
    bowl = shape(takes("barrelmetal", which=range(0, 10), hi=1), hp=60, rate=0.72, long=1.1)
    tin = shape(k("impactmetal_heavy"), hp=90, rate=0.8, long=0.8)
    coals = shape(takes("stones", hi=1.5), hp=300, lp=6000, long=0.7)
    fire = shape(takes("firepoof", lo=0.2, hi=3), hp=60, long=1.1)
    spit = shape([part("firecrackle", 2, 3.4), part("firecrackle", 6, 7.4), part("firecrackle", 10, 11.4)], hp=300, long=1.2)
    drag = shape([part("r_chaindrag", 7.24, 9.29), part("r_chaindrag", 0.13, 2.3), part("r_chaindrag", 3.15, 5.4)], hp=160, lp=8500, long=1.5, soft=0.25)
    tick = shape(takes("winch", lo=0.05, hi=1.2)[:8], hp=400, long=0.4)
    return {
        "wall-fall": Sound([cut(lay((t[i], -1), (brick[i], -2), (rubble[i], 0, 0.02), (fall[i], -2, 0.08), (rocks[i], -2, 0.12), (rubble[i + 2], -5, 0.55), (small[i], -13, 1.5)), 2.5) for i in range(3)], -20, tail=0.7),
        "chain-snap": Sound([cut(lay((snap[i], 0), (clang[i], -3, 0.004), (chain[i], -3, 0.04)), 0.85) for i in range(3)], -24, tail=0.25),
        "bowl-burst": Sound([cut(lay((t[i], -3), (bowl[i], 0), (tin[i], -2), (fire[i % len(fire)], -3, 0.02), (coals[i], -6, 0.12), (coals[i + 2], -9, 0.42), (spit[i], -12, 0.2)), 1.6) for i in range(3)], -20, tail=0.45),
        # It runs over an edge somewhere above, faster and faster.
        "chain-pull": Sound([cut(lay((drag[i], 0), (chain[i + 6], -6), (tick[i], -9), (tick[i + 3], -9, 0.3), (chain[i + 9], -7, 0.8)), 1.4) for i in range(3)], -25, tail=0.3, head=0.01),
    }


def tuned(key, a, f, long, rate=None):
    """A bell brought to one pitch: `f` in Hz of its strongest tone."""
    w = trim(load(key)[int(a * SR) : int((a + 6) * SR)])
    if rate is None:
        n = min(len(w), int(1.2 * SR))
        s = np.abs(np.fft.rfft(w[:n] * np.hanning(n), 4 * n))
        rate = f / (np.argmax(s) * SR / (4 * n))
    return even(cut(pitch(w, rate), long, 0.75))


def spoils():
    leather = [even(trim(load(f"kr_{n}"))) for n in ("dropleather", "handlesmallleather", "handlesmallleather2")]
    clink = shape(k("impactmetal_light"), hp=500, long=0.25)
    plate = shape(k("impactplate_light"), hp=300, lp=7000, long=0.35)
    coin = [even(trim(load(f"coin{i}"))) for i in range(1, 7)]
    hand = [even(trim(load(f"kr_{n}"))) for n in ("handlecoins", "handlecoins2")]
    ring = shape([load("shing")], hp=1200, rate=0.8, long=0.9)
    deep = shape(k("impactsoft_heavy"), rate=0.6, lp=300, long=0.5)
    # D, F, A and the D above them: the key in which the night is played.
    d5, f5, a5, d6 = 587.3, 698.5, 880.0, 1174.7
    bell = lambda f, long: tuned("glassbell", 0.15, f, long)  # noqa: E731
    gong = shape([tuned("gongsoft", 0.1, 146.8, 3.4)], lp=2600)
    low = shape([tuned("shipbell", 0.62, d5 / 2, 3.0)], lp=4200)
    slide = [even(trim(load(f"kc_cardslide{i}"))) for i in (1, 3, 5, 7)]
    lay_ = [even(trim(load(f"kc_cardplace{i}"))) for i in range(1, 5)]
    fan = even(trim(load("kc_cardfan1")))
    _, med, _ = air()
    tinkle = shape(takes("spurs", which=(2, 4, 8, 10, 13, 17), hi=1.6), hp=1200, long=0.5)
    shop = shape([part("shopbell", 0.42, 1.2), part("shopbell", 2.55, 3.2), part("shopbell", 4.6, 5.2)], hp=1500, long=0.5)
    horn = [part("cowhorn", 0.1, 3.7), part("cowhorn", 7.57, 9.1)]
    return {
        "loot-common": Sound([cut(lay((leather[i], 0), (clink[i], -9, 0.03)), 0.35) for i in range(3)], -35, tail=0.1),
        "loot-magic": Sound([cut(lay((plate[i], 0), (leather[i], -4), (bell(f, 1.1), -5, 0.05)), 1.1) for i, f in enumerate((a5, f5))], -31, tail=0.5),
        "loot-rare": Sound([cut(lay((plate[i + 2], 0), (ring[0], -5, 0.02), (bell(d5, 1.8), -3, 0.05), (bell(a, 1.7), -4, 0.17), (coin[i], -13, 0.1)), 1.9) for i, a in enumerate((f5, a5))], -27.5, tail=0.8),
        # Heard through any fight: low iron first, then three bells that climb, and all of it rings out for three seconds.
        "loot-legendary": Sound([cut(lay((deep[0], -2), (gong[0], -2), (low[0], -4, 0.02), (ring[0], -9, 0.03), (bell(d5, 2.6), -2, 0.12), (bell(f5, 2.5), -2, 0.27), (bell(a5, 2.4), -2, 0.42), (bell(d6, 2.4), -2, 0.6)), 3.3)], -22, tail=1.4),
        "card-turn": Sound([cut(lay((slide[i], 0), (med[i * 3], -4, 0.02), (lay_[i], -2, 0.2), (fan, -9, 0.05)), 0.5) for i in range(4)], -26, tail=0.1),
        # Somebody runs with a full purse and small bells on it.
        "purse": Sound([cut(lay((coin[i], -2), (hand[i % 2], -5), (tinkle[i], 0, 0.02), (shop[i % 3], -8)), 0.5) for i in range(6)], -32, tail=0.18),
        "horn-call": Sound([cut(lay((shape([horn[0]], rate=0.72, lp=2600)[0], 0), (shape([horn[0]], rate=0.36, lp=900)[0], -7)), 3.2, 0.3)], -25, tail=0.9, head=0.05),
    }


def storm():
    far = [fade(lowpass(highpass(load(key)[int(a * SR) : int((a + long) * SR)], 30), 520), 0.5, long * 0.5) for key, a, long in (("thunderlong", 0.2, 6.5), ("thunderroll", 7.0, 6.0), ("thunder2", 0.4, 6.0))]
    # The old recordings swell for a second. A stroke close by does not: what comes later is let down.
    near = []
    for key in ("thunderdist", "thunderdull"):
        w = cut(lowpass(even(trim(load(key))), 3600), 3.4, 0.7)
        near.append(even(w * (0.22 + 0.78 * np.exp(-np.arange(len(w)) / SR / 0.45))))
    zap = shape(takes("arcs2", lo=0.03, hi=1.5) + takes("arcing", lo=0.03, hi=1.5), hp=500, lp=9000, long=0.5)
    snap = shape(takes("whips", lo=0.02, hi=0.6), hp=500, rate=0.8, long=0.2)
    return {
        "thunder-far": Sound(far, -29, tail=2.5, head=0.4),
        # The stroke itself: it tears first and rolls after.
        "thunder-near": Sound([cut(lay((near[i], 0), (snap[i], -2), (snap[i + 2], -5, 0.05), (zap[i], -7, 0.01)), 3.4, 0.6) for i in range(2)], -19, tail=1.2),
        "stroke-soon": Sound([cut(lay((zap[i], 0), (zap[i + 2], -3, 0.2), (zap[i + 4], -5, 0.45)), 0.9) for i in range(3)], -31, tail=0.3, head=0.01),
    }


def loop_of(name, loop, loud_):
    return {f"air-{name}": Sound([loop], loud_, loop=True)}


DEEDS = {
    "moves": moves,
    "place": place,
    "spoils": spoils,
    "storm": storm,
    # Rain on stone, on leaves and soil, on a roof high above, and wind that carries ash.
    "air-rain": lambda: loop_of("rain", bed("rainhard", 2.4, 12, hp=250, lp=9000, much=0.6, cross=2), -40),
    "air-rain-leaves": lambda: loop_of("rain-leaves", bed("rainsteady", 6, 13, hp=180, lp=6500, much=0.6, cross=2), -40),
    "air-rain-roof": lambda: loop_of("rain-roof", bed("rainroof", 0.6, 7, hp=70, lp=2200, much=0.6, cross=1.6), -42),
    "air-ash": lambda: loop_of("ash", bed("desertwind", 3.2, 12, hp=60, lp=2600, rate=0.78, cross=2, also=(strip("rainsteady", 20, 16, hp=3500, lp=8000, rate=0.7), -17)), -40),
}
