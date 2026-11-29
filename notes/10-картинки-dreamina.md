# Картинки для портала: стиль и промпты для Dreamina

## Что взято у Тинькофф (сайт до 2022 года)

Смотрел архивную главную страницу tinkoff.ru за октябрь 2021 (web.archive.org).

- **Шапка-баннер:** светло-серая полоса, слева заголовок в две строки, под ним 2–3 строки текста и одна жёлтая кнопка. Справа — один крупный объёмный предмет (карта на белом постаменте). Больше ничего.
- **Карточки продуктов:** сетка в три колонки. Сверху квадратная картинка на светло-сером фоне, под ней название, две строки текста и неяркая кнопка.
- **Картинки:** это не фотографии людей, а студийные 3D-сцены. Белые матовые кубы и постаменты, мягкий свет, мягкая тень, один-два предмета в фирменном жёлтом (копилка, ручка, карта). Много воздуха, никакого текста на картинке.
- **Почему это работает:** все картинки сняты «в одной студии» — один фон, один свет, один акцентный цвет. Поэтому разные продукты выглядят одной семьёй.

Вывод для нас: нужна не подборка стоковых фото, а серия сцен в одной «студии» с одним акцентным цветом — нашей ягодной розой.

## Общие правила серии

- Формат: квадрат 1:1, не меньше 1536 × 1536. Для обложки шапки — отдельно 4:5 (вертикаль).
- Фон: очень светлый серый `#F5F6F7`, без градиентов и узоров.
- Акцент: ягодная роза `#C4476E`; второй цвет — чёрный графит `#1F1F1F`, его совсем немного.
- Никаких надписей, логотипов, водяных знаков, людей и лиц.
- Предмет стоит в правой нижней части кадра, слева и сверху — пустое место.

**Общий хвост промпта** (добавлять к каждому сюжету):

```
minimalist 3D render, studio product shot, very light grey seamless background #F5F6F7,
matte white geometric podium blocks, soft diffused light from top left, soft realistic shadow,
single accent color berry rose #C4476E, tiny details in graphite black #1F1F1F,
clean composition with lots of empty space on the left, object placed at lower right,
no text, no letters, no logo, no people, no faces, high detail, 1:1
```

**Что вписать в поле «негатив»** (если оно есть):

```
text, letters, watermark, logo, human, face, hands, clutter, busy background, gradient background,
neon, glossy plastic, cartoon, low quality
```

## Сюжеты

| № | Куда пойдёт | Файл | Что на картинке |
|---|---|---|---|
| 1 | Шапка чемпионата по умолчанию | `trophy.png` | Кубок |
| 2 | Шапка, номинации ресниц | `lashes.png` | Накладные ресницы и пинцет |
| 3 | Шапка, номинации бровей | `brows.png` | Кисть и баночка краски |
| 4 | Шапка, ламинирование | `lami.png` | Валики и флаконы |
| 5 | Блок «Как оценивают» | `scores.png` | Таблички с баллами |
| 6 | Блок «Жюри», заявка судьи | `judge.png` | Судейский молоток и медаль |
| 7 | Блок «Как участвовать» | `camera.png` | Фотоаппарат и кольцевая лампа |
| 8 | Итоги, Гран-при | `podium.png` | Пьедестал с короной |
| 9 | Лендинг платформы | `phone.png` | Телефон с ведомостью |
| 10 | Тарифы | `coins.png` | Стопка монет и билет |

Промпты (перед общим хвостом):

1. **Кубок**
   `a glossy berry rose trophy cup with two handles standing on a white matte podium, a small white star on the cup, a few white spheres nearby,`
2. **Ресницы**
   `a pair of elegant black false eyelashes lying on a berry rose velvet cushion, slim berry rose metal tweezers next to it, on white matte podium blocks,`
3. **Брови**
   `a slim angled eyebrow brush and a small round berry rose jar of brow tint with open lid, a white spoolie brush, arranged on white matte podium blocks,`
4. **Ламинирование**
   `three small white cosmetic bottles with berry rose caps and two soft silicone lash lift pads, arranged on stepped white matte podium blocks,`
5. **Баллы**
   `three white score paddles on short handles with berry rose circles on them, standing in a row on a white podium, one paddle slightly higher,`
6. **Судья**
   `a small white wooden judge gavel and a berry rose medal on a ribbon, lying on a white matte podium,`
7. **Фото работы**
   `a compact white camera and a white ring light on a small tripod with berry rose glow accent, on white matte podium blocks,`
8. **Пьедестал**
   `a three-step winners podium made of white matte blocks, a berry rose crown on the highest step, small berry rose confetti pieces frozen in the air,`
9. **Телефон**
   `a white smartphone standing upright showing abstract berry rose bars and circles interface without text, a berry rose check mark badge floating next to it, on a white podium,`
10. **Тарифы**
    `a neat stack of white coins with one berry rose coin on top and a berry rose ticket leaning on it, on a white matte podium,`

## Как генерировать, чтобы серия была единой

1. Сначала сделайте сюжет 1 (кубок), пока результат не понравится. Это эталон.
2. Остальные генерируйте с этой картинкой как образцом стиля (в Dreamina — «референс»/«стиль по изображению»), влияние 50–70 %.
3. Если в кадр лезет текст или лицо — перегенерируйте, не правьте.
4. Бесплатных генераций в Dreamina ограниченное число в день. Десяти сюжетов с 2–3 попытками на каждый хватит на два-три дня; начните с первых четырёх — они нужны для шапки.

## Что сделать с готовыми файлами

Положите PNG в папку `app/img/hero/` под именами из таблицы и скажите мне. Я подключу их в выбор картинки для шапки (сейчас там четыре рисованные заглушки) и расставлю по блокам страницы чемпионата и лендинга.
