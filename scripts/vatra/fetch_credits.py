"""Writes down where every fetched file comes from. python -I scripts/vatra/fetch_credits.py RAW
  public/textures/vatra/CREDITS.txt    for everybody: file, author, source, licence. Only the block between the two marks is written anew.
  docs/vatra/assets.md                 for whoever builds with them: how large, how many triangles, what it is good for."""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
HERE, PUBLIC, RAW = ROOT / 'scripts/vatra', ROOT / 'public', pathlib.Path(sys.argv[1])
SETS, MODELS = PUBLIC / 'textures/vatra', PUBLIC / 'assets/vatra/models'
known = {}
for kind in ('models', 'textures', 'hdris'):
    known |= json.loads((RAW / 'polyhaven' / f'list-{kind}.json').read_text(encoding='utf-8'))


def source(name):
    """Its title, who made it, where it is."""
    if name[0].isupper() and re.fullmatch(r'[A-Za-z]+\d+[A-Z]?', name):
        return name, 'Lennart Demes, ambientCG', f'https://ambientcg.com/a/{name}'
    return known[name]['name'], ', '.join(known[name]['authors']) + ', Poly Haven', f'https://polyhaven.com/a/{name}'


def kb(*files):
    return round(sum(f.stat().st_size for f in files) / 1024)


tiles = json.loads((HERE / 'fetch_tiles.json').read_text(encoding='utf-8'))
plans = json.loads((HERE / 'fetch_models.json').read_text(encoding='utf-8'))
skies = dict(re.findall(r"^    '(\w+)': \('(\w+)'", (HERE / 'fetch_skies.py').read_text(encoding='utf-8'), re.M))
scans = {k: (f, [int(n) for n in t.split(',')], [float(n) for n in s.split(',')]) for k, f, t, s in re.findall(
    r"^  '([\w-]+)': \{ family: '(\w+)', tris: \[([^\]]+)\], size: \[([^\]]+)\] \}", (ROOT / 'src/games/vatra/art/scanList.ts').read_text(encoding='utf-8'), re.M)}
looks = (ROOT / 'src/games/vatra/stage/looks.ts').read_text(encoding='utf-8')

# --- the public list
FROM, TO = '=== Scans from open libraries (written by scripts/vatra/fetch_credits.py) ===', '=== End of the scans ==='
lines = [FROM, '', 'All of these are given away under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/),',
         'see https://polyhaven.com/license and https://docs.ambientcg.com/license. No credit is asked for; here it is all the same, with thanks.',
         'All were changed for this game: made smaller and lighter, coloured anew, some laid over each other.', '']


def credit(what, names):
    lines.append(what)
    for name in dict.fromkeys(names):
        title, who, where = source(name)
        lines.append(f'    "{title}" by {who}, CC0 1.0, {where}')


for name, q in tiles.items():
    if (SETS / name).is_dir():
        credit(f'textures/vatra/{name}/*.webp', [q['src'], *(o['src'] for o in q.get('over', []))])
for name, scan in skies.items():
    credit(f'textures/vatra/sky/{name}.webp', [scan])
for family, plan in plans.items():
    mine = [k for k in scans if scans[k][0] == family]
    if mine:
        lines += ['', f'textures/vatra/models/{family}-albedo.webp, {family}-normal.webp, {family}-orm.webp: baked from the scans of the models below']
        for name in mine:
            credit(f'assets/vatra/models/{name}.glb', [plan['models'][name]['src']])
lines += ['', TO]
file = SETS / 'CREDITS.txt'
text = file.read_text(encoding='utf-8') if file.exists() else f'''VATRA: where the pictures and models of public/textures/vatra and public/assets/vatra come from.
Everybody appends a block of their own. Paths are those inside of public/.

=== Made for this game ===

The project's own:
textures/vatra/slate-wall, slate-floor, basalt-wall, basalt-floor, obsidian-wall, obsidian-floor: surfaces
textures/vatra/trim-slate, trim-basalt, trim-obsidian, relief, old-gold, lava, ice, decals: surfaces
textures/vatra/steel, leather, cloth, bone: surfaces
assets/vatra/models/k-*.glb, kits-*.webp, lands-*.webp: carved stone and what belongs to the lands, built in Blender

Taken as it is:
assets/vatra/draco/*: the decoder for the models, by the authors of Draco (Google), Apache License 2.0, https://github.com/google/draco

{FROM}
{TO}
'''
a, b = text.index(FROM), text.index(TO) + len(TO)
file.write_text(text[:a] + '\n'.join(lines) + text[b:], encoding='utf-8', newline='\n')

# --- the list for builders
GOOD = {
    'cliffs': 'cliffs behind and beside a place, open at the back, look to +z', 'rocks': 'boulders in the way, stones beside it, scree', 'wood': 'woods, banks, crypts that roots broke into',
    'things': 'what people left behind', 'statues': 'halls, graves, shrines',
}
used = {}
for zone, body in re.findall(r"^  (\w+): \{(.*?)^  \},?$", looks, re.M | re.S):
    for slot, name in re.findall(r"(\w+): scan\('([\w-]+)'", body):
        used.setdefault(name, []).append(f'{zone} {slot}')
out = ['# VATRA: what came from open libraries', '',
       'Written by `scripts/vatra/fetch_credits.py`, so change it there. Authors and links: `public/textures/vatra/CREDITS.txt`. All of it is CC0 1.0.',
       'How to fetch and convert everything again: the top of `scripts/vatra/fetch.py`. Raw files lie outside of the repository.', '',
       '## Models', '',
       'File: `public/assets/vatra/models/<id>.glb` (Draco; meshes `lod0`, `lod1`, `lod2`; metres, foot at y = 0, no material). One sheet for a family:',
       '`public/textures/vatra/models/<family>-{albedo,normal,orm}.webp`; the normals are those of the model, not of its skin. To set some down:',
       '`fetchScans()` in a loader and `layScans()` in a builder, both from `src/games/vatra/art/scans.ts`. They take light, fog, snow and moss of the land,',
       'and stone takes the colour of its rock.',
       'In the game: all boulders and pebbles (`art/strewn.ts`), and what was left behind along the walls and rims (`art/leavings.ts`, where the groups are).', '']
for family, plan in plans.items():
    mine = [k for k in scans if scans[k][0] == family]
    if not mine:
        continue
    sheet = kb(*SETS.glob(f'models/{family}-*.webp'))
    out += [f'### {family}: {GOOD[family]}', '', f'Sheet {sheet} KB, {plan["size"]} pixels, models {kb(*(MODELS / f"{k}.glb" for k in mine))} KB.', '',
            '| id | source | licence | triangles | wide, high, deep (m) | KB |', '| --- | --- | --- | --- | --- | --- |']
    for k in mine:
        _, tris, size = scans[k]
        out.append(f'| `{k}` | {plan["models"][k]["src"]} (Poly Haven) | CC0 | {" / ".join(map(str, tris))} | {" x ".join(f"{n:.2f}" for n in size)} | {kb(MODELS / f"{k}.glb")} |')
    out.append('')
out += ['## Surfaces that repeat', '',
        'Folder: `public/textures/vatra/<set>/`: `albedo`, `normal` (green is up), `roughness`, `ao`, `height` (white is on top), iron also `metallic`. In `stage/looks.ts`: `scan(\'<set>\', ...)`.', '',
        '| set | source | licence | where | pixels | KB |', '| --- | --- | --- | --- | --- | --- |']
for name, q in tiles.items():
    if (SETS / name).is_dir():
        size = q.get('size', 1024)
        out.append(f'| `{name}` | {" + ".join(dict.fromkeys([q["src"], *(o["src"] for o in q.get("over", []))]))} | CC0 | {", ".join(used.get(name, ["free to take"]))} | {size} | {kb(*(SETS / name).glob("*.webp"))} |')
out += ['', 'For figures and loot, 512 pixels, the project\'s own: `steel`, `leather`, `cloth`, `bone`.', '',
        '## Skies', '', '`public/textures/vatra/sky/<name>.webp`, 2048 x 576: x once around, y from the zenith to 11.25 degrees under the horizon, light = value * value * 6.', '',
        '| name | source | licence | KB |', '| --- | --- | --- | --- |']
out += [f'| `{name}` | {scan} (Poly Haven) | CC0 | {kb(SETS / "sky" / f"{name}.webp")} |' for name, scan in skies.items()]
total = kb(*(f for n in [*tiles, 'steel', 'leather', 'cloth', 'bone', 'sky'] for f in (SETS / n).glob('*.webp')), *(f for k in plans for f in SETS.glob(f'models/{k}-*.webp')), *(MODELS / f'{k}.glb' for k in scans))
out += ['', f'All together {total / 1024:.1f} MB. Nobody downloads all of it: each land fetches its own, and the browser keeps what it has seen.', '']
(ROOT / 'docs/vatra/assets.md').write_text('\n'.join(out), encoding='utf-8', newline='\n')
print(len(scans), 'models,', len(tiles), 'sets,', round(total / 1024, 1), 'MB')
