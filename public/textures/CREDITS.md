# Where the textures come from

Everything here is made by `scripts/textures.py`; the sources stay untouched.

## Drawings of ANUN.io

Made for this game. The originals are kept outside the repository; `scripts/textures.py` looks for them in `figma-export/threejs_textures_pack/`.

| File | Used by |
| --- | --- |
| `arcane/rune_ring_emissive.webp` | runes set into the Arcane Tavern table |
| `cyber/circuit_ring_emissive.webp` | circuit set into the Cyber Arcade table |
| `sakura/petal_sprite.webp` | falling petals of Sakura Twilight, with real transparency |
| `orbital/planet_albedo.webp` | the planet under Orbital Deck |
| `orbital/nebula_sky.webp` | the sky around Orbital Deck |
| `lofi/rain_ripple_sprite.webp` | rain rings in the puddles of Lo-Fi Rainy Desk on Balanced |
| `shared/card_foil_pattern.webp` | foil on Wild and action cards |
| `shared/fx_shockwave_ring.webp` | shockwaves |
| `shared/fx_spark_soft.webp` | sparks, embers and star dust |

## Surfaces: MIT

From [corysimmons/pbr](https://github.com/corysimmons/pbr), <https://pbr.corysimmons.com>, 1K maps, OpenGL normals.
`arm.webp` holds ambient occlusion, roughness and metalness in red, green and blue.
They were levelled so that repeats do not show; rust was removed from the metals, the brass was hammered and the stone was cut into flags.

| Folder in `pbr/` | Source material |
| --- | --- |
| `walnut`, `cedar`, `timber` | `palletwalnut`, `palletcedar`, `palletpitch` |
| `brass`, `titanium`, `hull` | `brass`, `bore`, `rivettitanium` |
| `flagstone` | `gabbrov` |
| `carbon` | `brake` |
| `felt`, `baize`, `leather` | `kevlar`, `mantle`, `skingraphite` |
| `linen` (normal only) | `nylonssand` |

> MIT License
>
> Copyright (c) 2026 Cory Simmons
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Panoramas: CC0

By [Poly Haven](https://polyhaven.com), public domain. Taken from the copies in
[corysimmons/pbr](https://github.com/corysimmons/pbr) and made smaller for reflections.

| File | Source |
| --- | --- |
| `env/studio.hdr` | [Studio Small 09](https://polyhaven.com/a/studio_small_09) |
| `env/sunset.hdr` | [Venice Sunset](https://polyhaven.com/a/venice_sunset) |
