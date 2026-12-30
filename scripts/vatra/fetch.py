"""Fetches what VATRA takes from open libraries, in the small sizes it needs. python -I scripts/vatra/fetch.py RAW [models|surfaces|skies]
RAW is a folder outside of the repository with two gigabytes of room. What is there already is not fetched again.
What is fetched stands in fetch_models.json, fetch_tiles.json and SKIES below. Afterwards, for each family F of fetch_models.json:
  blender -b --factory-startup --disable-autoexec -P scripts/vatra/fetch_models.py -- RAW OUT F      bakes it, some minutes each
  python -I scripts/vatra/fetch_pack.py OUT F...                                                   writes it into public/ and into art/scanList.ts
  python -I scripts/vatra/fetch_tiles.py RAW; fetch_skies.py RAW; fetch_worn.py                      the pictures that tile, the skies
  python -I scripts/vatra/fetch_credits.py RAW                                                       CREDITS.txt and docs/vatra/assets.md
Both libraries give everything away under CC0: polyhaven.com/license, docs.ambientcg.com/license."""
import concurrent.futures
import hashlib
import io
import json
import pathlib
import re
import sys
import urllib.request
import zipfile

AGENT = {'User-Agent': 'asset-fetch/1.0'}

HERE = pathlib.Path(__file__).resolve().parent
TILES = json.loads((HERE / 'fetch_tiles.json').read_text(encoding='utf-8')).values()
SCANS = sorted({name for q in TILES for name in (q['src'], *(o['src'] for o in q.get('over', [])))})
MODELS = sorted({m['src'] for f in json.loads((HERE / 'fetch_models.json').read_text(encoding='utf-8')).values() for m in f['models'].values()})
# Poly Haven writes its names small, ambientCG begins with a capital.
SURFACES = [name for name in SCANS if name[0].islower()]
MORE = [name for name in SCANS if name[0].isupper()]

SKIES = """
overcast_soil_puresky belfast_sunset_puresky scythian_tombs_puresky snow_field_2_puresky kloofendal_overcast_puresky
""".split()


def ask(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as answer:
        return answer.read()


def keep(url, to, md5=None):
    if to.exists() and to.stat().st_size:
        return 0
    data = ask(url)
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise OSError(f'{url} came broken')
    to.parent.mkdir(parents=True, exist_ok=True)
    to.write_bytes(data)
    return len(data)


def model(raw, name):
    home = raw / 'polyhaven' / name
    files = json.loads(ask(f'https://api.polyhaven.com/files/{name}'))
    entry = files['gltf']['1k']['gltf']
    got = keep(entry['url'], home / f'{name}.gltf', entry['md5'])
    for path, part in entry['include'].items():
        to = (home / path).resolve()
        if home.resolve() in to.parents:
            got += keep(part['url'], to, part['md5'])
    return got


def surface(raw, name):
    home = raw / 'polyhaven' / name
    files = json.loads(ask(f'https://api.polyhaven.com/files/{name}'))
    got = 0
    for kind in ('Diffuse', 'nor_gl', 'arm', 'Displacement', 'AO', 'Rough'):
        entry = files.get(kind, {}).get('2k' if kind in ('Diffuse', 'nor_gl') else '1k', {})
        entry = entry.get('jpg') or entry.get('png')
        if entry:
            got += keep(entry['url'], home / f'{kind.lower()}{pathlib.Path(entry["url"]).suffix}', entry['md5'])
    return got


def more(raw, name):
    home = raw / 'ambientcg' / name
    if home.exists() and any(home.iterdir()):
        return 0
    data = ask(f'https://ambientcg.com/get?file={name}_1K-JPG.zip')
    home.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as box:
        for item in box.infolist():
            # Pictures only, and only under their own plain name.
            if re.fullmatch(r'[\w.-]+\.jpg', item.filename) and item.file_size < 40 << 20:
                (home / item.filename.split('_')[-1].lower()).write_bytes(box.read(item))
    return len(data)


def sky(raw, name):
    files = json.loads(ask(f'https://api.polyhaven.com/files/{name}'))
    entry = files['hdri']['2k']['hdr']
    return keep(entry['url'], raw / 'polyhaven' / name / f'{name}_2k.hdr', entry['md5'])


if __name__ == '__main__':
    raw = pathlib.Path(sys.argv[1])
    what = sys.argv[2:] or ['models', 'surfaces', 'skies']
    jobs = [(how, name) for key, how, names in (('models', model, MODELS), ('surfaces', surface, SURFACES), ('surfaces', more, MORE), ('skies', sky, SKIES)) if key in what for name in names]
    # Who made what.
    for kind in ('models', 'textures', 'hdris'):
        keep(f'https://api.polyhaven.com/assets?t={kind}', raw / 'polyhaven' / f'list-{kind}.json')
    total = 0
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for (how, name), job in [((how, name), pool.submit(how, raw, name)) for how, name in jobs]:
            try:
                got = job.result()
                total += got
                print(name, round(got / 1048576, 1), 'MB', flush=True)
            except Exception as why:
                print(name, 'FAILED', why, flush=True)
    print(round(total / 1048576), 'MB fetched')
