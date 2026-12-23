# ANUN.io in Figma

[Українською нижче](#anunio-у-figma)

## Two steps

1. **Save the page.** Open `/?figma-kit=1` on the site or on your own server (`npm run dev`, then `http://localhost:5199/?figma-kit=1`). Wait until the counter says everything is ready, about 40 seconds, and press **Save as one HTML file**.
2. **Import it.** In Figma open the plugin [html.to.design](https://html.to.design), choose the **File** tab and drop the file there. Every screen becomes a frame named like `hub-desktop-dark`, with real text, vector icons and separate plates.

The free plan of the plugin allows [10 imports in 30 days](https://html.to.design/docs/pro-plan). Everything in one file is one import, but a large one. For a lighter file add to the address:

| Address | What is on the page |
| --- | --- |
| `/?figma-kit=1` | Components and all 16 screens, desktop and phone, dark and light |
| `/?figma-kit=1&size=phone` | Phones only. Also `desktop` and `landscape` |
| `/?figma-kit=1&screens=hub,lobby,game` | Only these screens, without the components |
| `/?figma-kit=1&lang=uk` | In Ukrainian |

Screens: `hub`, `menu`, `online`, `lobby`, `game`, `stickers`, `design`, `profile`, `medals`, `settings`, `pack`, `linking`, `lost`, `spy-menu`, `spy-lobby`, `spy-game`.

The page shows a made-up player and never touches a saved profile.

## Colours, type and sizes

- **Figma Variables:** open Variables, create a new collection by import and drop `variables/dark.json` and `variables/light.json` together. Each file becomes a mode. This needs a paid plan: [Figma's help](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables) does not list the free one.
- **Free plan:** load `design-tokens.json` with the Tokens Studio plugin. It holds the sets `core`, `dark` and `light`, and both themes are set up.

## Icons and pictures

Drag any `.svg` onto the canvas.

| Folder | What is inside |
| --- | --- |
| `icons/ui` | Every interface icon, the stickers icon among them. Coloured with `currentColor` |
| `icons/wifi` | Five connection states for each theme |
| `icons/suits` | Suit signs, for the interface and for print on cards |
| `icons/rules` | Pictures of the house rules |
| `art` | Cartridges, menu pictures, avatars |
| `cards` | Cards and backs of every deck |

The numbers on the cards are live text in Unbounded. Figma has the font, a browser without it shows another one.

## What stays a picture

The 3D table, Bluemoji and the small card previews in MyDesign. Everything else can be edited.

## Keeping it fresh

`npm run figma:export` writes this folder again from the code. The tests fail when a colour or an icon changed and the folder did not.

---

# ANUN.io у Figma

## Два кроки

1. **Збережи сторінку.** Відкрий `/?figma-kit=1` на сайті або на своєму сервері (`npm run dev`, далі `http://localhost:5199/?figma-kit=1&lang=uk`). Зачекай приблизно 40 секунд, доки лічильник скаже, що все готово, і натисни **Зберегти одним HTML-файлом**.
2. **Імпортуй.** У Figma відкрий плагін [html.to.design](https://html.to.design), обери вкладку **File** і перетягни туди файл. Кожен екран стане фреймом із назвою на зразок `hub-desktop-dark`: зі справжнім текстом, векторними іконками й окремими плашками.

Безкоштовний план плагіна дає [10 імпортів на 30 днів](https://html.to.design/docs/pro-plan). Усе одним файлом — це один імпорт, але великий. Щоб файл був легшим, допиши до адреси:

| Адреса | Що на сторінці |
| --- | --- |
| `/?figma-kit=1` | Елементи й усі 16 екранів: комп’ютер і телефон, темна й світла тема |
| `/?figma-kit=1&size=phone` | Лише телефон. Також `desktop` і `landscape` |
| `/?figma-kit=1&screens=hub,lobby,game` | Лише ці екрани, без елементів |
| `/?figma-kit=1&lang=uk` | Українською |

Назви екранів: `hub`, `menu`, `online`, `lobby`, `game`, `stickers`, `design`, `profile`, `medals`, `settings`, `pack`, `linking`, `lost`, `spy-menu`, `spy-lobby`, `spy-game`.

На сторінці вигаданий гравець. Твій збережений профіль вона не чіпає.

## Кольори, шрифти й розміри

- **Змінні Figma:** відкрий Variables, створи нову колекцію імпортом і перетягни `variables/dark.json` та `variables/light.json` разом. Кожен файл стане режимом. Для цього потрібен платний план: у [довідці Figma](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables) безкоштовного серед доступних немає.
- **Безкоштовний план:** завантаж `design-tokens.json` у плагін Tokens Studio. Там набори `core`, `dark` і `light`, обидві теми вже налаштовані.

## Іконки й малюнки

Перетягни будь-який `.svg` на полотно.

| Тека | Що всередині |
| --- | --- |
| `icons/ui` | Усі іконки інтерфейсу, зокрема наліпки. Колір — `currentColor` |
| `icons/wifi` | П’ять станів з’єднання для кожної теми |
| `icons/suits` | Знаки мастей: для інтерфейсу й для друку на картах |
| `icons/rules` | Малюнки домашніх правил |
| `art` | Картриджі, малюнки меню, аватари |
| `cards` | Карти й сорочки всіх колод |

Цифри на картах — живий текст шрифтом Unbounded. У Figma він є, а браузер без нього покаже інший.

## Що лишається картинкою

3D-стіл, Bluemoji та маленькі карти в MyDesign. Решту можна редагувати.

## Як оновити

`npm run figma:export` перезаписує цю теку з коду. Якщо колір чи іконка змінилися, а тека ні, тести про це скажуть.
