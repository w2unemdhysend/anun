# Текстури для ефектів: що згенерувати

Гра працює і без цих картинок: зараз усі ефекти намальовані кодом. Із картинками великі ефекти матимуть справжній вогонь, дим і бризки. Якщо робити не все, почни з перших трьох.

## Загальні правила

- Формат PNG або JPG, рівно квадрат, 2048 × 2048 (для панорам розмір указано окремо).
- Тло **чисто чорне** (#000000), без градієнта й шуму. Гра зробить чорне прозорим сама, вирізати нічого не треба.
- Жодних рамок, ліній сітки, підписів, тіней на тлі та водяних знаків.
- Кадри в сітці однакові за розміром, предмет стоїть у центрі кожної клітинки й не торкається її країв.
- Малюнок білий або сірий, якщо не сказано інакше: колір (червоний, жовтий, синій, зелений) гра додасть сама.
- Готові файли поклади в `figma-export/fx/` з указаною назвою або просто скинь у чат.

## 1. Полум’я: `flame-4x4.png`

```
Sprite sheet of a stylized game fire burst, exactly 4 columns by 4 rows, 16 equal square frames, read left to right, top to bottom. The same flame in every frame: it ignites, grows, curls and breaks into small wisps, and the last frame is almost empty. Hand-painted arcade game VFX, clean readable shapes, white-hot core, light grey edges, grayscale only. Each flame centered in its cell with empty space around it, nothing crosses cell borders. Pure black background #000000. No grid lines, no text, no frame, no ground, no smoke. Square image 2048x2048.
```

## 2. Блискавка: `lightning-2x2.png`

```
Sprite sheet, exactly 2 columns by 2 rows, 4 equal square cells, each with a different electric lightning bolt. Every bolt runs from the top center to the bottom center of its cell, with 3 to 5 thin side branches. Stylized hand-painted game VFX, sharp angular shapes, bright white core with a thin soft grey glow. Grayscale only. Pure black background #000000. No grid lines, no text, no clouds, no ground. Square image 2048x2048.
```

## 3. Дим: `smoke-4x4.png`

```
Sprite sheet of a stylized puff of smoke, exactly 4 columns by 4 rows, 16 equal square frames, read left to right, top to bottom. One round puff appears, swells, turns slowly and dissolves into thin wisps; the last frame is almost empty. Hand-painted arcade game VFX with soft but clearly shaped lobes, lit from the upper left, light grey to dark grey, grayscale only. Centered in each cell, nothing crosses cell borders. Pure black background #000000. No grid lines, no text. Square image 2048x2048.
```

## 4. Бризки води: `splash-4x4.png`

```
Sprite sheet of a water crown splash seen from the side and slightly from above, exactly 4 columns by 4 rows, 16 equal square frames, read left to right, top to bottom. A drop hits, a crown of water rises, breaks into round droplets and falls back. Stylized hand-painted game VFX, crisp white highlights, light grey body, grayscale only. The waterline stays at the same height in every cell. Pure black background #000000. No grid lines, no text, no container. Square image 2048x2048.
```

## 5. Плями туші: `ink-2x2.png`

```
Sprite sheet, exactly 2 columns by 2 rows, 4 equal square cells, each with a different brush-and-ink splatter seen from directly above, as in Japanese sumi-e: one heavy round blot, one long dry brush stroke, one burst of thin streaks, one ring drawn with a single stroke. The ink itself is WHITE, with real dry-brush texture and small drops around it, on a pure black background #000000. Grayscale only. No paper texture, no grid lines, no text, no seal. Square image 2048x2048.
```

## 6. Паморозь: `frost-2x2.png`

```
Sprite sheet, exactly 2 columns by 2 rows, 4 equal square cells, each with a different ice crystal pattern growing outward from the center of its cell, like frost on a window: feathery branches, sharp needles, a six-pointed snow crystal, a cracked ice star. Fine crisp detail, white and light grey only, fading out before the cell border. Pure black background #000000. No grid lines, no text. Square image 2048x2048.
```

## 7. Комікс-спалахи: `pop-2x2.png`

```
Sprite sheet, exactly 2 columns by 2 rows, 4 equal square cells, each with a different empty comic book impact burst: a spiky explosion star, a round cloud burst, a ring of speed lines, a starburst with halftone dots. Bold clean ink shapes, white and light grey only, flat, no letters and no words inside. Pure black background #000000. No grid lines. Square image 2048x2048.
```

## За бажанням: панорами для піксельного світу

Одна картинка замінила б найдальший шар арени. Розмір 3072 × 528 (або ширше, відношення близько 5,8 : 1), це **не** чорне тло, а повна картинка.

```
Wide panoramic pixel art background for a video game, real 1:1 pixel art with one consistent pixel size, limited palette of about 32 colors, dithering, no anti-aliasing, no blur. Scene: {SCENE}. Horizon in the lower third, calm and darker in the middle, more detail at the left and right sides. No characters, no text, no logos, no user interface. Aspect ratio about 5.8:1, seamless from the left edge to the right edge.
```

Замість `{SCENE}` підстав, наприклад:

- `a medieval fantasy town on a hill at dusk, warm windows, two moons`
- `a deep-sea reef with a sunken city and shafts of light`
- `a Japanese valley with a pagoda, cherry trees and a pink sunset`
- `the inside of a huge steam foundry with furnaces and gears`
- `a space station above a blue planet, distant nebula`

Назва файлу: `far-<арена>.png`, наприклад `far-tavern.png`.
