"""What the figures of VATRA are made of."""
import kit


def plate(name='plate', tone=0.03, wear=0.012, tint=(1.0, 1.0, 1.04), rust=0.25):
    """Blackened armour, bright where it has been hit."""
    n = kit.Nodes(name)
    big = n.noise(5, 6, 0.6)
    c = n.mix(big, tuple(tone * 0.75 * t for t in tint), tuple(tone * 1.8 * t for t in tint))
    red = n.math('MULTIPLY', n.ramp(n.noise(9, 8, 0.7), (0.54, 0.0), (0.72, 1.0)), rust)
    c = n.mix(red, c, (0.075, 0.03, 0.013))
    worn = n.math('MULTIPLY', n.edges(wear, 4), n.ramp(n.noise(16, 5), (0.34, 0.25), (0.62, 1.0)))
    c = n.mix(worn, c, (0.42, 0.40, 0.38))
    r = n.mix(worn, n.ramp(n.noise(30, 4), (0.3, 0.34), (0.7, 0.52)), (0.26, 0.26, 0.26))
    return n.set(color=c, metal=0.92, rough=r, normal=n.bump(n.noise(22, 5, 0.6), 0.16, 0.012))


def gold(name='gold', tone=1.0):
    n = kit.Nodes(name)
    d = n.ramp(n.noise(14, 6, 0.65), (0.33, 0.0), (0.62, 1.0))
    c = n.mix(d, (0.14 * tone, 0.075 * tone, 0.025 * tone), (0.68 * tone, 0.42 * tone, 0.15 * tone))
    return n.set(color=c, metal=1.0, rough=n.ramp(n.noise(40, 3), (0.3, 0.24), (0.7, 0.42)), normal=n.bump(n.noise(34, 4), 0.10, 0.01))


def cloth(name, tone, edge=None, rough=0.88):
    """Wool: threads, stains, and paler where it is rubbed."""
    n = kit.Nodes(name)
    dark = tuple(c * 0.45 for c in tone)
    pale = edge or tuple(min(1, c * 1.9 + 0.012) for c in tone)
    c = n.mix(n.ramp(n.noise(3.4, 7, 0.68), (0.30, 0.0), (0.66, 1.0)), dark, tone)
    c = n.mix(n.math('MULTIPLY', n.edges(0.02, 4), 0.75), c, pale)
    g = n.add('ShaderNodeSeparateXYZ', {'Vector': n.coords()})
    weave = n.math('ADD', n.noise(90, 2), n.math('MULTIPLY', n.noise(12, 5), 1.2))
    del g
    return n.set(color=c, rough=rough, sheen=0.12, normal=n.bump(weave, 0.30, 0.012))


def leather(name='leather', tone=(0.075, 0.036, 0.017)):
    n = kit.Nodes(name)
    c = n.mix(n.ramp(n.noise(7, 6, 0.65), (0.32, 0.0), (0.66, 1.0)), tuple(t * 0.5 for t in tone), tone)
    c = n.mix(n.math('MULTIPLY', n.edges(0.012, 4), 0.8), c, tuple(t * 2.6 for t in tone))
    return n.set(color=c, rough=n.ramp(n.noise(24, 4), (0.3, 0.46), (0.7, 0.68)), normal=n.bump(n.cells(46), 0.22, 0.008))


def bone(name='bone', tone=(0.50, 0.41, 0.28), dark=(0.095, 0.060, 0.032)):
    n = kit.Nodes(name)
    old = n.ramp(n.noise(8, 7, 0.7), (0.34, 0.0), (0.60, 1.0))
    c = n.mix(old, dark, tone)
    # Earth sits where no wind reaches.
    c = n.mix(n.ramp(n.dirt(0.05, 4), (0.30, 1.0), (0.85, 0.0)), c, tuple(d * 0.55 for d in dark))
    c = n.mix(n.math('MULTIPLY', n.edges(0.012, 4), 0.5), c, tuple(min(1, t * 1.45) for t in tone))
    return n.set(color=c, rough=0.62, sub=0.04, normal=n.bump(n.noise(40, 5, 0.65), 0.22, 0.008))


def wood(name='wood', tone=(0.085, 0.045, 0.022)):
    n = kit.Nodes(name)
    v = n.add('ShaderNodeMapping', {'Vector': n.coords(), 'Scale': (22, 22, 2.2)})
    grain = n.noise(1.0, 6, 0.65, vector=v.outputs[0])
    c = n.mix(n.ramp(grain, (0.32, 0.0), (0.64, 1.0)), tuple(t * 0.38 for t in tone), tone)
    return n.set(color=c, rough=0.68, normal=n.bump(grain, 0.35, 0.01))


def steel(name='steel', tone=0.36, rust=0.0):
    n = kit.Nodes(name)
    c = n.mix(n.noise(9, 6), (tone * 0.62,) * 3, (tone * 1.1, tone * 1.1, tone * 1.12))
    if rust:
        c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(7, 8, 0.72), (0.40, 0.0), (0.58, 1.0)), rust), c, (0.085, 0.030, 0.011))
    c = n.mix(n.edges(0.008, 4), c, (0.62, 0.60, 0.57))
    return n.set(color=c, metal=1.0 - rust * 0.35, rough=n.ramp(n.noise(26, 4), (0.3, 0.26), (0.7, 0.46 + rust * 0.2)), normal=n.bump(n.noise(30, 4), 0.12, 0.008))


def ember(name='ember', power=5.0, hot=(1.0, 0.36, 0.05), cold=(0.55, 0.045, 0.004), scale=6):
    n = kit.Nodes(name)
    h = n.noise(scale, 4, 0.6, distortion=0.8)
    return n.set(color=(0.02, 0.008, 0.004, 1), rough=0.9, glow=n.ramp(h, (0.34, cold), (0.62, hot)), power=n.math('MULTIPLY', n.ramp(h, (0.30, 0.35), (0.66, 1.0)), power))


def void(name='void'):
    """The inside of a hood."""
    n = kit.Nodes(name)
    return n.set(color=(0.0035, 0.0035, 0.004, 1), rough=1.0, spec=0.0)


def flame(name='flame', power=5.0, hot=(1.0, 0.50, 0.12), mid=(1.0, 0.24, 0.02), rim=(0.75, 0.06, 0.004)):
    """Bright inside, thin and orange at its edge."""
    n = kit.Nodes(name)
    f = n.add('ShaderNodeLayerWeight', {'Blend': 0.45}).outputs['Facing']
    k = n.math('ADD', f, n.math('MULTIPLY', n.math('SUBTRACT', n.noise(14, 3), 0.5), 0.35))
    c = n.ramp(k, (0.05, hot), (0.45, mid), (0.85, rim))
    return n.set(color=(0, 0, 0, 1), spec=0.0, glow=c, power=power, alpha=n.ramp(k, (0.45, 1.0), (0.95, 0.0)))


def mist(name='mist'):
    """Cloth that turns into nothing towards its lower end."""
    n = kit.Nodes(name)
    g = n.add('ShaderNodeSeparateXYZ', {'Vector': n.coords()})
    thin = n.math('ADD', n.math('MULTIPLY', g.outputs[2], 1.0), n.math('MULTIPLY', n.math('SUBTRACT', n.noise(7, 5), 0.5), 0.5))
    a = n.add('ShaderNodeMapRange', {'Value': thin, 'From Min': -1.15, 'From Max': -0.45, 'To Min': 0.0, 'To Max': 1.0})
    c = n.mix(n.ramp(n.noise(5, 6), (0.3, 0.0), (0.66, 1.0)), (0.010, 0.013, 0.017), (0.050, 0.060, 0.068))
    c = n.mix(n.math('MULTIPLY', n.edges(0.02, 4), 0.8), c, (0.17, 0.21, 0.23))
    return n.set(color=c, rough=0.9, sheen=0.3, alpha=a, glow=(0.02, 0.06, 0.09, 1), power=0.22, normal=n.bump(n.noise(30, 4), 0.3, 0.012))


def patina(name='patina', metal=(0.30, 0.19, 0.075), green=(0.040, 0.105, 0.085), much=0.75):
    """Brass that has been under water or earth: green where nobody touches it."""
    n = kit.Nodes(name)
    c = n.mix(n.noise(9, 5), tuple(v * 0.5 for v in metal), metal)
    old = n.math('MULTIPLY', n.ramp(n.noise(6, 8, 0.7), (0.38, 0.0), (0.62, 1.0)), much)
    c = n.mix(old, c, green)
    c = n.mix(n.ramp(n.dirt(0.06, 4), (0.30, 0.9), (0.85, 0.0)), c, (0.012, 0.022, 0.020))
    c = n.mix(n.math('MULTIPLY', n.edges(0.010, 4), 0.8), c, tuple(min(1, v * 2.1) for v in metal))
    r = n.mix(old, (0.36,) * 3, (0.78,) * 3)
    return n.set(color=c, metal=n.math('SUBTRACT', 0.95, n.math('MULTIPLY', old, 0.75)), rough=r, normal=n.bump(n.noise(30, 5, 0.65), 0.24, 0.010))


def flesh(name='flesh', tone=(0.150, 0.128, 0.086), sick=(0.050, 0.060, 0.030), bruise=(0.062, 0.016, 0.026)):
    """Dead for long. Veins show, and it is not dry."""
    n = kit.Nodes(name)
    c = n.mix(n.ramp(n.noise(3.2, 6, 0.6), (0.34, 0.0), (0.64, 1.0)), sick, tone)
    c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(4.4, 7, 0.7), (0.47, 0.0), (0.66, 1.0)), 0.85), c, bruise)
    vein = n.ramp(n.cells(9, 'DISTANCE_TO_EDGE', vector=n.add('ShaderNodeVectorMath', {0: n.coords(), 1: n.add('ShaderNodeTexNoise', {'Scale': 6.0, 'Vector': n.coords()}).outputs['Color']}, operation='ADD').outputs[0]), (0.0, 1.0), (0.055, 0.0))
    c = n.mix(n.math('MULTIPLY', vein, 0.55), c, (0.030, 0.018, 0.034))
    c = n.mix(n.ramp(n.dirt(0.06, 4), (0.30, 1.0), (0.85, 0.0)), c, (0.028, 0.012, 0.010))
    h = n.math('ADD', n.noise(38, 5, 0.65), n.math('MULTIPLY', vein, 0.5))
    return n.set(color=c, rough=n.ramp(n.noise(14, 4), (0.3, 0.34), (0.7, 0.66)), normal=n.bump(h, 0.28, 0.010))


def scales(name='scales', dark=(0.0085, 0.020, 0.020), pale=(0.060, 0.090, 0.066), size=30):
    n = kit.Nodes(name)
    v = n.add('ShaderNodeMapping', {'Vector': n.coords(), 'Scale': (1.0, 1.0, 0.72)}).outputs[0]
    cell = n.cells(size, vector=v)
    c = n.mix(n.ramp(n.noise(5, 6, 0.62), (0.34, 0.0), (0.66, 1.0)), dark, pale)
    c = n.mix(n.ramp(cell, (0.25, 0.0), (0.75, 0.9)), c, tuple(t * 0.35 for t in dark))
    c = n.mix(n.math('MULTIPLY', n.edges(0.012, 4), 0.55), c, tuple(t * 2.0 for t in pale))
    return n.set(color=c, rough=n.ramp(n.noise(11, 4), (0.3, 0.34), (0.7, 0.56)), spec=0.45, normal=n.bump(n.math('SUBTRACT', 1.0, cell), 0.5, 0.010))


def bark(name='bark', tone=(0.062, 0.045, 0.030), green=(0.034, 0.046, 0.012), much=0.7):
    """Furrows along the limb, and moss on what looks up."""
    n = kit.Nodes(name)
    long = n.add('ShaderNodeMapping', {'Vector': n.coords(), 'Scale': (1.0, 1.0, 0.16)}).outputs[0]
    crack = n.cells(24, 'DISTANCE_TO_EDGE', vector=long)
    grain = n.noise(34, 6, 0.65, vector=long)
    c = n.mix(n.ramp(grain, (0.34, 0.0), (0.66, 1.0)), tuple(t * 0.42 for t in tone), tone)
    c = n.mix(n.ramp(crack, (0.0, 1.0), (0.10, 0.0)), c, tuple(t * 0.14 for t in tone))
    c = n.mix(n.math('MULTIPLY', n.edges(0.014, 4), 0.7), c, tuple(t * 2.6 for t in tone))
    up = n.add('ShaderNodeSeparateXYZ', {'Vector': n.add('ShaderNodeNewGeometry').outputs['Normal']}).outputs[2]
    wet = n.math('MULTIPLY', n.ramp(n.math('ADD', n.math('MULTIPLY', up, 0.35), n.noise(5, 7, 0.7)), (0.52, 0.0), (0.74, 1.0)), much)
    c = n.mix(wet, c, green)
    h = n.math('ADD', n.math('MULTIPLY', n.ramp(crack, (0.0, 0.0), (0.16, 1.0)), 1.0), n.math('MULTIPLY', grain, 0.5))
    return n.set(color=c, rough=0.86, normal=n.bump(h, 0.6, 0.014))


def moss(name='mossy', dark=(0.012, 0.018, 0.005), pale=(0.070, 0.086, 0.020)):
    n = kit.Nodes(name)
    c = n.mix(n.ramp(n.noise(26, 6, 0.7), (0.32, 0.0), (0.68, 1.0)), dark, pale)
    c = n.mix(n.ramp(n.noise(3.5, 4), (0.45, 0.0), (0.70, 0.6)), c, (0.085, 0.066, 0.022))
    return n.set(color=c, rough=0.95, sheen=0.2, normal=n.bump(n.noise(70, 4, 0.7), 0.6, 0.012))


def coral(name='coral', tone=(0.300, 0.105, 0.070), pale=(0.520, 0.360, 0.260)):
    n = kit.Nodes(name)
    c = n.mix(n.ramp(n.noise(8, 6, 0.6), (0.34, 0.0), (0.68, 1.0)), tuple(t * 0.35 for t in tone), tone)
    c = n.mix(n.math('MULTIPLY', n.edges(0.012, 4), 0.9), c, pale)
    pore = n.cells(60)
    return n.set(color=c, rough=0.78, normal=n.bump(pore, 0.5, 0.008))


def everything():
    g = kit.glow
    return {
        'plate': plate('plate', 0.050, 0.016),
        'plate2': plate('plate2', 0.085, 0.013, (1.0, 0.98, 0.95), 0.12),
        'black': plate('black', 0.018, 0.014, (1.0, 1.03, 1.10), 0.45),
        'gold': gold(),
        'oldgold': gold('oldgold', 0.55),
        'red': cloth('red', (0.125, 0.014, 0.010)),
        'coal': cloth('coal', (0.022, 0.021, 0.026)),
        'plum': cloth('plum', (0.034, 0.013, 0.040)),
        'lining': cloth('lining', (0.34, 0.085, 0.014)),
        'moss': cloth('moss', (0.040, 0.050, 0.022)),
        'moss2': cloth('moss2', (0.022, 0.027, 0.015)),
        'ivory': cloth('ivory', (0.34, 0.265, 0.165), (0.50, 0.41, 0.28)),
        'grey': cloth('grey', (0.085, 0.085, 0.092)),
        'rag': cloth('rag', (0.060, 0.042, 0.030)),
        'shroud': cloth('shroud', (0.040, 0.050, 0.058), (0.15, 0.18, 0.20)),
        'night': cloth('night', (0.0075, 0.0085, 0.012), (0.030, 0.036, 0.048)),
        'leather': leather(),
        'strap': leather('strap', (0.032, 0.018, 0.011)),
        'skin': cloth('skin', (0.30, 0.15, 0.09), rough=0.55),
        'bone': bone(),
        'oldbone': bone('oldbone', (0.30, 0.255, 0.19), (0.060, 0.044, 0.030)),
        'wood': wood(),
        'steel': steel(),
        'rust': steel('rust', 0.20, 0.8),
        'ember': ember(),
        'flame': flame(),
        'coldflame': flame('coldflame', 5.0, (0.42, 0.85, 1.0), (0.06, 0.42, 1.0), (0.01, 0.08, 0.42)),
        'deadbone': bone('deadbone', (0.175, 0.155, 0.125), (0.030, 0.025, 0.021)),
        'arrow': g('arrow', (1.0, 0.42, 0.06), 2.2),
        'holy': g('holy', (1.0, 0.46, 0.10), 4.0),
        'cold': g('cold', (0.10, 0.55, 1.0), 4.0),
        'chill': ember('chill', 4.0, (0.16, 0.62, 1.0), (0.01, 0.06, 0.16)),
        'mist': mist(),
        'void': void(),
    }
