# DPC Website — WordPress-ready prototype

Файли структуровані для зручного портування у кастомну WordPress theme. Це **не** готова WordPress theme — це HTML/CSS/JS прототип з чітко позначеними інтеграційними точками для WordPress.

---

## Структура файлів

```
dpc-wp-ready/
├── index.html              ← Усі сторінки прототипу в одному файлі, розбиті на partials у коментарях
├── README.md               ← Цей файл
├── assets/
│   ├── styles.css          ← Усі стилі (CSS variables, mobile-responsive)
│   ├── main.js             ← Навігація + завантаження даних + рендеринг
│   └── quote-cart.js       ← Логіка Quote Cart (localStorage, окремий файл бо найскладніша частина)
└── data/
    ├── site-copy.json      ← Всі тексти (hero, sections, page copy)
    ├── solutions.json      ← 5 категорій з кольорами і descriptions
    ├── items.json          ← 52 unique items з їх Solutions/Subsections
    ├── testimonials.json   ← 3 testimonials
    ├── featured-collections.json ← 6 curated collections
    └── partners.json       ← 5 partner logos (текстові)
```

---

## Як це працює

### Прототип
1. `index.html` містить **усі сторінки** як SPA (single-page app)
2. При завантаженні, `main.js` робить fetch до JSON-файлів з папки `data/`
3. Дані вставляються у HTML через `data-copy="..."` атрибути та через шаблони
4. Навігація між сторінками — JavaScript показує/ховає `<div class="page">` секції
5. Quote Cart зберігається у `localStorage` — items залишаються при перезавантаженні

### Як це планується мапитися на WordPress

| Прототип | WordPress |
|---|---|
| `index.html` секції з коментарями `===== PAGE: home =====` | `front-page.php`, `page-templates/*.php` |
| `data/solutions.json` | "Solution" Custom Post Type |
| `data/items.json` | "Merchandise Item" Custom Post Type + ACF |
| `data/testimonials.json` | "Testimonial" Custom Post Type |
| `data/featured-collections.json` | "Collection" Custom Post Type |
| `data/site-copy.json` | ACF Options page або Customizer |
| `data-copy="..."` атрибути | `the_field()` / `get_field()` ACF calls |
| `data-wp-loop="..."` атрибути | WP_Query loops |
| JavaScript SPA навігація | Звичайні `<a href="...">` лінки |
| `localStorage` cart | Залишається `localStorage` АБО WP REST API |
| `submitQuote()` mock alert | `wp_mail()` + WordPress AJAX endpoint |

Усі WordPress інтеграційні точки в коді позначені коментарями типу:
- `WP-DATA:` — місце для server-side rendering
- `WP-LOOP:` — місце для WP_Query
- `WP-COPY:` — текст, який треба підключити до WordPress
- `WP-SUBMIT:` — місце для form submission endpoint
- `WP-MENU:` — місце для wp_nav_menu()
- `WP-FILE:` — обробка file upload через wp_handle_upload()

---

## Що клієнт має редагувати через WordPress admin

Раймонд (клієнт) повинен мати можливість редагувати через WP admin:

**Items (Merchandise Item CPT)**
- Назва item
- Solutions, у яких item з'являється (taxonomy або relation)
- Subsections (taxonomy)
- Image (звичайний WP featured image)
- Опис (опційно)

**Solutions (Solution CPT)**
- Назва
- Short description
- Approach paragraph
- Color from / Color to (для градієнтів — ACF color picker)
- Icon (ACF text або image)
- Hero image (звичайний WP featured image для lifestyle imagery)

**Testimonials (Testimonial CPT)**
- Quote
- Author name
- Author role / organization

**Featured Collections (Collection CPT)**
- Title
- Description
- Color from / Color to (ACF color picker)
- Hero image

**Partners (Partner CPT)**
- Name
- Logo image (звичайний WP featured image)

**Site copy (ACF Options сторінка або Customizer)**
- Hero headline, lead, CTA texts
- Section titles, eyebrows, lead paragraphs
- Process steps (repeater)
- Footer texts
- Contact email
- Privacy notice text

---

## Quote Cart — найскладніша частина

Quote Cart logic знаходиться у `assets/quote-cart.js` окремим файлом.

**Поведінка:**
- На сторінках каталогу/item, є кнопка "Save to Quote Request"
- При кліку — item додається у `cart` array
- Cart зберігається у `localStorage` (ключ `dpc_quote_cart`)
- Лічильник cart показується в header pill
- При переході на Quote Request сторінку — cart рендериться як список з полями quantity, item budget, notes
- Можна додавати custom items через модалку "+ Add another item manually"
- При submit форми — все відправляється разом

**Для WordPress треба:**
1. Кнопка "Save to Quote Request" на кожному item card — використовує `data-item-name="..."` атрибут
2. Cart logic — залишається JS, працює через `localStorage` (або переписати на WP REST API для server-side сесій — це **складніше**)
3. Form submission — переписати `submitQuote()` функцію на WP AJAX endpoint
4. Server-side handler:
   - Sanitize всі поля
   - Обробити file upload через `wp_handle_upload()`
   - Sендити email на `sales@doubleportionusa.com` через `wp_mail()`
   - Sендити auto-confirmation на email користувача
   - Опційно — зберегти як CPT "Quote Request" для record-keeping

---

## CSS

Усі стилі в одному файлі `assets/styles.css`. Використовує CSS variables (`--color-*`, `--font-*`, тощо). Mobile-responsive через @media queries. Чорний/білий тип з accent кольорами forest green + warm gold.

В WordPress можна enqueue через `wp_enqueue_style()` у `functions.php`.

---

## Шрифти

Google Fonts:
- **Fraunces** (serif) — для headings, premium editorial feel
- **Inter** (sans) — для body text, clean professional

Можна замінити на інші, якщо клієнт захоче.

---

## Що **не** включено у прототип

- Реальні product images (тільки placeholder іконки)
- Реальні lifestyle imagery для Solution pages (тільки кольорові градієнти)
- Реальні partner logos (тільки текстові placeholders)
- Backend (form submission — це для WordPress)
- WordPress functions, hooks, або PHP файли
- Privacy Policy / Terms of Service тексти (клієнт надає сам)
- "How We Work" сторінка (клієнт надає копію)
- 404 сторінка

---

## Як відкрити локально

Через `localhost` — бо fetch() для JSON файлів вимагає HTTP сервер, а не file:// протокол.

```bash
cd dpc-wp-ready
python3 -m http.server 8000
# Відкрити http://localhost:8000
```

Або через будь-який static file server.

---

## Питання / поправки

Якщо щось незрозуміло у дизайні або структурі — пишіть. Я готова обговорити будь-які поправки до того, як ви розпочнете порт у WordPress.
