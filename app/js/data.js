// Демо-данные: чемпионат «Lash & Brow Cup 2026».
// Имена участников и судей вымышленные. Работы, категории, Гран-при и спец-призы взяты из прошлой ведомости организатора
// (materials/Оценки_призовые места.xlsx). Баллы по ВК-303 — реальные ответы четырёх судей
// (materials/ВК-303 (Ответы).xlsx). Остальные баллы сгенерированы так, чтобы итоговый процент
// был близок к прошлой ведомости. Критерии всех номинаций, кроме бровей краской, — шаблоны
// по практике других чемпионатов, пока эксперт не прислал настоящие формы.

export const VERSION = 13;
import { price, minimum, wholesale, agentFee } from './tariffs.js';

// Дистрибьютор на рынке РФ: 12 организаторов, 23 чемпионата, 875 человек. Все имена и названия вымышленные.
// Чемпионат: [название, людей внутри, тариф (null — ещё не активирован)].
const DIST_ORGS = [
  // первая строка — сама дистрибьютор: она же организатор своих чемпионатов и активирует их со своего баланса
  ['Екатерина Лаврова', [['Lash & Brow Cup 2026', 40, 'full', 'online'], ['Lash & Brow Cup Весна 2027', 0, null, 'online']]],
  ['Дарья Ветрова', [['Brow Battle Казань', 48, 'judging', 'offline'], ['Brow Battle Онлайн', 41, 'judging', 'online']]],
  ['Алёна Крюкова', [['Северное сияние', 31, 'full', 'online']]],
  ['Инна Белова', [['Золотая ресница', 163, 'full', 'offline'], ['Золотая ресница Junior', 33, 'judging', 'online'], ['Золотая ресница Зима 2027', 0, null, 'offline']]],
  ['Светлана Орлова', [['Lami Cup', 38, 'count', 'online']]],
  ['Юлия Громова', [['Взгляд года', 40, 'full', 'online'], ['Взгляд года Онлайн', 29, 'judging', 'online']]],
  ['Карина Юсупова', [['Volga Lash Fest', 52, 'full', 'offline']]],
  ['Нина Зайцева', [['Beauty Battle Сибирь', 47, 'judging', 'offline'], ['Beauty Battle Урал', 36, 'count', 'offline']]],
  ['Ольга Литвинова', [['Brow Queen', 44, 'full', 'online'], ['Brow Queen Онлайн', 0, null, 'online']]],
  ['Татьяна Мельник', [['Черноморский кубок', 36, 'full', 'offline'], ['Черноморский кубок Junior', 27, 'judging', 'online']]],
  ['Вера Данилова', [['Lash Art Питер', 49, 'full', 'offline'], ['Lash Art Онлайн', 31, 'judging', 'online']]],
  ['Элина Сафина', [['Tatar Lash Cup', 42, 'judging', 'online'], ['Tatar Brow Cup', 48, 'count', 'online'], ['Tatar Cup Весна', 0, null, 'online']]],
];
// Организаторы, которые покупают у портала напрямую (страны без дистрибьютора). ref — кто привёл: агент получает вознаграждение.
// units — сколько работ (онлайн) или участников (офлайн): от них зависит цена.
export const HOLD_DAYS = 14; // вознаграждение агента начисляется через столько дней после оплаты — на случай возврата
export const DIRECT_ORGS = [
  { id: 'x1', name: 'Айше Йылмаз', country: 'Турция', ref: 'd1', champs: [{ name: 'Istanbul Lash Cup', plan: 'full', format: 'online', units: 120, paid: true, daysAgo: 64 }] },
  { id: 'x2', name: 'Лейла Мамедова', country: 'Азербайджан', ref: 'd1', champs: [{ name: 'Baku Brow Fest', plan: 'judging', format: 'online', units: 45, paid: true, daysAgo: 6 }, { name: 'Baku Lash Open', plan: 'full', format: 'offline', units: 80, paid: false, daysAgo: 3 }] },
  { id: 'x3', name: 'Мария Лопес', country: 'Мексика', ref: null, champs: [{ name: 'México Lash Masters', plan: 'full', format: 'online', units: 90, paid: true, daysAgo: 48 }] },
];
function seedDistributor() {
  const day = 86400000;
  const ledger = [{ kind: 'topup', amount: 80000, what: 'оплата по счёту', at: Date.now() - 200 * day }];
  let n = 0;
  const orgs = DIST_ORGS.map(([name, champs], oi) => ({
    id: 'o' + (oi + 1), name, email: `org${oi + 1}@example.com`, own: oi === 0,
    champs: champs.map(([cname, people, plan, format], ci) => {
      const at = Date.now() - (190 - n * 9) * day;
      if (plan) {
        n += 1;
        // при активации списывается оптовый минимум тарифа, после закрытия приёма — остаток по фактическому размеру
        const base = wholesale(minimum(plan, format));
        const rest = wholesale(price(plan, format, people)) - base;
        ledger.push({ kind: 'activation', plan, format, amount: -base, what: `${cname} · ${name}`, at });
        if (rest > 0) ledger.push({ kind: 'usage', plan, format, count: people, amount: -rest, what: `${cname} · ${name}`, at: at + 30 * day });
        if (n === 9) ledger.push({ kind: 'topup', amount: 80000, what: 'оплата картой', at: at + day });
      }
      return { id: `c${oi + 1}-${ci + 1}`, name: cname, people, plan, format, at: plan ? at : null };
    }),
  }));
  // вознаграждение агента: доля от оплаченных чемпионатов, которые она привела напрямую; зачисляется на баланс после удержания
  for (const o of DIRECT_ORGS.filter((x) => x.ref === 'd1')) for (const c of o.champs.filter((x) => x.paid && x.daysAgo >= HOLD_DAYS)) {
    ledger.push({ kind: 'reward', amount: agentFee(price(c.plan, c.format, c.units)), what: `${c.name} · ${o.name}, ${o.country}`, at: Date.now() - (c.daysAgo - HOLD_DAYS) * day });
  }
  ledger.sort((a, b) => a.at - b.at);
  return { id: 'd1', name: 'ApexChamp Россия', market: 'Россия', person: 'Екатерина Лаврова', email: 'partner@example.com', orgs, ledger };
}

// Регалии и описание судей для страницы чемпионата. Вымышленные, как и имена.
const JUDGE_ABOUT = [
  { title: 'Тренер по наращиванию, 11 лет в профессии', bio: 'Основатель школы мастеров, автор курса по моделированию взгляда. Судит международные онлайн-чемпионаты с 2021 года.' },
  { title: 'Призёр международных чемпионатов', bio: 'Первые места в номинациях «Классика» и «2–5 D». Преподаёт объёмное наращивание и готовит мастеров к чемпионатам.' },
  { title: 'Эксперт по ламинированию', bio: 'Работает с составами с 2018 года, технолог бренда. В оценке особенно внимательна к изгибу и чистоте разделения.' },
  { title: 'Бровист-тренер', bio: 'Специализируется на окрашивании и долговременной укладке бровей. Автор обучающих программ для начинающих мастеров.' },
  { title: 'Судья с опытом 20+ чемпионатов', bio: 'В жюри региональных и международных чемпионатов. Известна подробными разборами работ для участников.' },
];

// Даты демо-чемпионата считаются от сегодняшнего дня, чтобы афиша и обратный отсчёт всегда были живыми.
// У каждого этапа свои: во время приёма срок подачи впереди, после оглашения все даты в прошлом.
const DAY_SHIFT = { setup: [30, 45, 47], submission: [9, 21, 23], judging: [-5, 7, 9], published: [-20, -7, -2] };
export function demoDates(stage) {
  const iso = (days) => { const d = new Date(Date.now() + days * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const [a, b, c] = DAY_SHIFT[stage] || DAY_SHIFT.judging;
  return { submitUntil: `${iso(a)}T23:59`, deadline: `${iso(b)}T23:59`, announce: iso(c) };
}

const c = (id, group, name, max, hint = '') => ({ id, group, name, max, hint });

export const TEMPLATE_NAMES = { lash: 'Как у наращивания ресниц', lami: 'Как у ламинирования', browColor: 'Как у бровей краской', browDu: 'Как у ДУ бровей', empty: 'С нуля: один критерий' };

export const TEMPLATES = {
  lash: {
    penaltyMax: 10,
    penaltyHint: 'Склейки, отслойки, слёты — −1 за каждую; покраснение слизистой; нарушение регламента',
    photos: ['Глаза закрыты', 'Глаза открыты', 'Правый глаз', 'Левый глаз', 'Отступ крупно', 'Профиль'],
    criteria: [
      c('impression', 'Моделирование', 'Общее впечатление', 10, 'Аккуратность, симметрия, эстетика, гармония с внешностью модели'),
      c('modeling', 'Моделирование', 'Моделирование взгляда', 10, 'Эффект, цвет, изгиб, длина и толщина подходят модели'),
      c('symmetry', 'Моделирование', 'Симметричность', 10, 'Углы на одинаковом расстоянии, длины по зонам, одинаковая густота'),
      c('clean', 'Техника', 'Чистота исполнения', 10, 'Без комочков клея, катышков, остатков косметики'),
      c('offset', 'Техника', 'Отступ', 10, 'От 0,2 до 1 мм, равномерный. Нет отступа — 0'),
      c('transition', 'Техника', 'Плавность перехода', 10, 'Без «ступенек» и «торчунов»'),
      c('direction', 'Техника', 'Направление', 10, 'Ресницы параллельны друг другу'),
      c('outer', 'Проработка', 'Внешние углы', 10, 'Первые 10 ресниц, −1 за каждую пропущенную'),
      c('inner', 'Проработка', 'Внутренние углы', 10, 'От слёзного канала, первые 10 ресниц'),
      c('fill', 'Проработка', 'Общее заполнение', 10, 'Наращена каждая натуральная ресница'),
    ],
  },
  lami: {
    penaltyMax: 10,
    penaltyHint: 'Покраснение глаз; обломанные и кривые кончики — −1 за каждый',
    photos: ['До', 'После, анфас', 'Правый глаз', 'Левый глаз', 'Профиль'],
    criteria: [
      c('complexity', 'Модель', 'Сложность модели', 10, 'Длина, толщина, направление роста ресниц, нулевые зоны'),
      c('symmetry', 'Результат', 'Симметричность', 15, 'Завиток и направление одинаковые на обоих веках'),
      c('curl', 'Результат', 'Изгиб', 15, 'Плавный, равномерный, без заломов, в одной плоскости'),
      c('parallel', 'Результат', 'Однонаправленность', 15, 'Ресницы параллельны, без эффекта «Х»'),
      c('color', 'Результат', 'Окрашивание и цвет', 15, 'Равномерно от корней до кончиков, цвет подходит модели'),
      c('clean', 'Чистота', 'Чистота работы', 15, 'Без следов состава, краски и клея на коже и в межресничке'),
      c('separation', 'Чистота', 'Распушённость', 15, 'Ресницы разделены, без «сосулек» и склеек'),
    ],
  },
  browColor: {
    penaltyMax: 10,
    penaltyHint: 'Стрижка бровей, травмы кожи, заломленные волоски, сильное покраснение, декоративная косметика',
    photos: ['До', 'После', 'Правая бровь', 'Левая бровь', 'Крупно', 'Профиль'],
    criteria: [
      c('asym', 'Сложность модели', 'Асимметрия бровей', 5, '0 — нет · 1–2 — едва заметная · 3 — заметная · 4–5 — сильно заметная'),
      c('growth', 'Сложность модели', 'Направление роста и текстура волос', 5, '1–2 нормальное · 3 незначительно нарушенное · 4 нарушенное · 5 сильно нарушенное'),
      c('density', 'Сложность модели', 'Густота волосков', 5, 'Чем гуще, тем выше балл'),
      c('shape', 'Сложность модели', 'Сложность природной формы', 5, 'Форма и наклон: падающие, восходящие, прямые, дугообразные'),
      c('clean', 'Форма и чистота', 'Чистота работы', 10, 'Без остатков красителя, броупасты, воска, недощипанных волосков'),
      c('start', 'Форма и чистота', 'Начало бровей', 3, 'Правильно ли подобрано, подходит ли модели'),
      c('height', 'Форма и чистота', 'Высота', 3, 'Правильно ли подобрана, подходит ли модели'),
      c('tails', 'Форма и чистота', 'Направление хвостов', 3, 'Правильно ли подобрано, подходит ли модели'),
      c('width', 'Форма и чистота', 'Ширина', 3, 'Правильно ли подобрана, подходит ли модели'),
      c('length', 'Форма и чистота', 'Длина бровей', 3, 'Правильно ли подобрана, подходит ли модели'),
      c('symmetry', 'Форма и чистота', 'Симметричность бровей', 15, 'Апексы по высоте и относительно центра, хвосты, начало — до 5 баллов за каждое'),
      c('color', 'Цвет и общее впечатление', 'Выбор цвета и оттенка', 10, 'Подходит ли модели'),
      c('stretch', 'Цвет и общее впечатление', 'Растяжка цвета', 10, 'Гармоничность переходов'),
      c('ugt', 'Цвет и общее впечатление', 'Соответствие УГТ', 10, 'Уровень глубины тона'),
      c('impression', 'Цвет и общее впечатление', 'Общее впечатление', 10, 'Подчеркнуть достоинства и скрыть недостатки без декоративной косметики'),
    ],
  },
  browDu: {
    penaltyMax: 10,
    penaltyHint: 'Остатки препаратов, повреждённая кожа, коррекция бритвой',
    photos: ['До', 'После', 'Правая бровь', 'Левая бровь', 'Профиль'],
    criteria: [
      c('complexity', 'Сложность модели', 'Сложность модели', 10, 'Структура бровей, повреждения, асимметрия'),
      c('impression', 'Форма', 'Общее впечатление', 15, 'Профессиональный уровень, эстетичность, качество'),
      c('symmetry', 'Форма', 'Симметричность', 15, 'Формы бровей совпадают'),
      c('structure', 'Форма', 'Строение брови', 15, 'Длина, ширина, излом, ось, посадка; подходит лицу'),
      c('shape', 'Форма', 'Оценка формы', 15, 'Плавность линий, направление волосков'),
      c('laying', 'Техника', 'Схема укладки', 10, 'Выглядит естественно, учитывает пропорции лица'),
      c('volume', 'Техника', 'Объёмность', 10, 'Сохранён живой натуральный объём'),
      c('hair', 'Техника', 'Состояние волосков', 10, 'Без заломов, фиксация равномерная по всей длине'),
    ],
  },
};

// Критерии техники исполнения: по ним разводят работы с одинаковым процентом (ответ эксперта, 21).
// Сложность модели и общее впечатление в технику не входят. Организатор меняет отметки в настройках номинации.
const TECH = {
  lash: ['clean', 'offset', 'transition', 'direction'],
  lami: ['symmetry', 'curl', 'parallel', 'color', 'clean', 'separation'],
  browColor: ['clean', 'start', 'height', 'tails', 'width', 'length', 'symmetry', 'stretch'],
  browDu: ['laying', 'volume', 'hair'],
};
for (const [tpl, ids] of Object.entries(TECH)) for (const cr of TEMPLATES[tpl].criteria) cr.tech = ids.includes(cr.id);
// Дробные баллы (с шагом 0,5) допускаются только в некоторых критериях (ответ эксперта, 11). В прошлой ведомости
// половинки были в «Густоте волосков»; остальные критерии — целые, пока эксперт не уточнит. Организатор меняет отметку.
const HALF = { browColor: ['density'] };
for (const [tpl, ids] of Object.entries(HALF)) for (const cr of TEMPLATES[tpl].criteria) cr.half = ids.includes(cr.id);

// Видео до и после (ответ эксперта, 31): в каждом направлении свои. Организатор меняет список в номинации или убирает его.
export const DEFAULT_VIDEOS = ['Видео до', 'Видео после'];
export const VIDEO_HINTS = {
  'Видео до': 'Исходное состояние модели: медленно поверните голову анфас → профиль, ровный дневной свет.',
  'Видео после': 'Итог работы при том же свете и с тех же ракурсов, что и видео «до». Без фильтров и монтажа.',
};
export const VIDEO_MAX_MB = 200;

export const PHOTO_HINTS = {
  'Глаза закрыты': 'Модель лежит, глаза закрыты, камера строго сверху. Видны оба глаза целиком, фокус на ресницах.',
  'Глаза открыты': 'Анфас, взгляд в камеру, без макияжа. Свет ровный, без теней на веках.',
  'Правый глаз': 'Крупно правый глаз, глаз закрыт, видно отступ от века и направление ресниц.',
  'Левый глаз': 'Крупно левый глаз, глаз закрыт, видно отступ от века и направление ресниц.',
  'Отступ крупно': 'Макро на линию роста: отступ 0,2–1 мм должен читаться без увеличения.',
  'Профиль': 'Вид сбоку с закрытыми глазами: изгиб и длина по зонам.',
  'До': 'Как было до процедуры. Тот же свет и ракурс, что и на фото «после».',
  'После': 'Итог целиком, анфас, без фильтров и ретуши.',
  'После, анфас': 'Итог целиком, анфас, глаза открыты, без фильтров.',
  'Правая бровь': 'Крупно правая бровь: головка, излом, хвост. Кожа вокруг чистая.',
  'Левая бровь': 'Крупно левая бровь: головка, излом, хвост. Кожа вокруг чистая.',
  'Крупно': 'Макро на волоски и окрашивание: растяжка цвета, чистота кожи.',
};

const BLOCKS = [
  { id: 'lash', name: 'Наращивание ресниц' },
  { id: 'lami', name: 'Ламинирование' },
  { id: 'brows', name: 'Брови' },
];

const NOMS = [
  ['classic', 'lash', 'Классика', '1xx', 'lash'],
  ['volume', 'lash', '2-5 D', '2xx', 'lash'],
  ['wet', 'lash', 'Мокрый эффект', '3xx', 'lash'],
  ['men', 'lash', 'Мужское наращивание', '4xx', 'lash'],
  ['lm', 'lash', 'L|M', '5xx', 'lash'],
  ['black', 'lash', 'Only black', '6xx', 'lash'],
  ['colorlash', 'lash', 'Цветное наращивание', '7xx', 'lash'],
  ['look', 'lash', 'Образ', '8xx', 'lash'],
  ['lami', 'lami', 'Ламинирование ресниц', 'LM-1xx', 'lami'],
  ['teen', 'lami', 'Подростковое лами', 'LM-2xx', 'lami'],
  ['colorlami', 'lami', 'Цветное лами', 'LM-3xx', 'lami'],
  ['menlami', 'lami', 'Мужское лами', 'LM-4xx', 'lami'],
  ['bk', 'brows', 'Брови краска', 'ВК-3xx', 'browColor'],
  ['bh', 'brows', 'Брови хна', 'ВХ-1xx', 'browColor'],
  ['mb', 'brows', 'Мужские брови', 'М-2xx', 'browColor'],
  ['du', 'brows', 'ДУ бровей', 'DU-4xx', 'browDu'],
];

const JUDGES = [
  ['j1', 'Полина Свирина', 'Россия'],
  ['j2', 'Татьяна Зимина', 'Россия'],
  ['j3', 'Анастасия Пришвина', 'Россия'],
  ['j4', 'Oksana Kern', 'Германия'],
  ['j5', 'Anastasia Jenson', 'Великобритания'],
  ['j6', 'Елена Аксёнова', 'Беларусь'],
  ['j7', 'Анна Готман', 'Россия'],
  ['j8', 'Анастасия Данилина', 'Россия'],
  ['j9', 'Тюркан Велиева', 'Азербайджан'],
  ['j10', 'Айгуль Алтынова', 'Казахстан'],
];

const JUDGES_BY_BLOCK = {
  lash: ['j5', 'j6', 'j7', 'j8', 'j9'],
  lami: ['j3', 'j6', 'j7', 'j8', 'j10'],
  brows: ['j1', 'j2', 'j3', 'j4'],
};

// id, имя, инстаграм, страна, бесплатное участие, работы на Гран-при
const PARTICIPANTS = [
  ['p1', 'Екатерина Дунина', '@meow.lash', 'Россия', false, ['101', '202', '601']],
  ['p2', 'Карина Медова', '@karina.lash.21', 'Россия', false, ['107', '206', '604']],
  ['p3', 'Melinda Gilan', '@melinda.lashes', 'Венгрия', false, ['207', '208', '702']],
  ['p4', 'Tuba Mikailova', '@kirpik.tuba', 'Азербайджан', false, []],
  ['p5', 'Tatjana Sakalis', '@deevelina.lash', 'Латвия', false, []],
  ['p6', 'Светлана Баранова', '@baranova.lash', 'Беларусь', true, []],
  ['p7', 'Katrīna Bilke', '@beautyspot.k', 'Латвия', false, []],
  ['p8', 'Arzu Ismailzade', '@lashes.by.arzu', 'Азербайджан', false, []],
  ['p9', 'Daryna Lysenko', '@nails.lait', 'Финляндия', false, []],
  ['p10', 'Olga Lesina', '@lesina.beauty', 'Латвия', false, []],
  ['p11', 'Татьяна Чубарова', '@tanya.mirova', 'Германия', false, []],
  ['p12', 'Александра Архипенко', '@a.rhipenko', 'Россия', false, ['LM-101', 'LM-301', 'LM-201']],
  ['p13', 'Маргарита Куликова', '@lash.rita.studio', 'Эстония', true, []],
  ['p14', 'Аделина Львова', '@adele.lami', 'Россия', true, []],
  ['p15', 'Анна Веселкина', '@lami.anna.nsk', 'Россия', true, []],
  ['p16', 'Юлия Филина', '@esthetic.lashes', 'Россия', false, ['LM-108', 'LM-203', 'LM-402']],
  ['p17', 'Ксения Грушевская', '@grusha.lami', 'Россия', false, []],
  ['p18', 'Iuliia Panina', '@panina.lash', 'Чехия', true, []],
  ['p19', 'Мирослава Ровная', '@mirel.brows', 'Беларусь', true, []],
  ['p20', 'Алина Берёзкина', '@alina.brows', 'Литва', false, []],
];

// код, номинация, участник, категория, процент в прошлой ведомости
const WORKS = [
  ['101', 'classic', 'p1', 'junior', 69.58], ['107', 'classic', 'p2', 'master', 81.0], ['108', 'classic', 'p3', 'expert', 76.0], ['109', 'classic', 'p4', 'junior', 70.83],
  ['202', 'volume', 'p1', 'junior', 70.25], ['206', 'volume', 'p2', 'master', 75.33], ['207', 'volume', 'p3', 'expert', 86.16], ['208', 'volume', 'p3', 'expert', 82.16], ['209', 'volume', 'p5', 'expert', 70.66], ['210', 'volume', 'p6', 'expert', 79.66],
  ['302', 'wet', 'p1', 'junior', 66.26], ['305', 'wet', 'p2', 'master', 71.34], ['306', 'wet', 'p7', 'expert', 72.53], ['307', 'wet', 'p5', 'expert', 41.74], ['308', 'wet', 'p8', 'junior', 59.84],
  ['401', 'men', 'p9', 'master', 71.7], ['403', 'men', 'p3', 'expert', 57.27],
  ['503', 'lm', 'p3', 'expert', 71.48], ['504', 'lm', 'p5', 'expert', 62.77], ['505', 'lm', 'p10', 'expert', 67.96], ['506', 'lm', 'p11', 'expert', 82.77],
  ['601', 'black', 'p1', 'junior', 68.41], ['604', 'black', 'p2', 'master', 76.25], ['605', 'black', 'p3', 'expert', 75.0],
  ['702', 'colorlash', 'p3', 'expert', 76.5],
  ['801', 'look', 'p3', 'expert', 82.33], ['802', 'look', 'p5', 'expert', 32.66],
  ['LM-101', 'lami', 'p12', 'expert', 75.37], ['LM-103', 'lami', 'p13', 'master', 84.37], ['LM-104', 'lami', 'p14', 'expert', 86.12], ['LM-106', 'lami', 'p15', 'expert', 84.5], ['LM-108', 'lami', 'p16', 'expert', 87.25], ['LM-109', 'lami', 'p17', 'expert', 75.0], ['LM-113', 'lami', 'p18', 'master', 74.75],
  ['LM-201', 'teen', 'p12', 'expert', 75.25], ['LM-203', 'teen', 'p16', 'expert', 81.37],
  ['LM-301', 'colorlami', 'p12', 'expert', 80.25], ['LM-302', 'colorlami', 'p16', 'expert', 79.87], ['LM-303', 'colorlami', 'p17', 'expert', 65.12],
  ['LM-402', 'menlami', 'p16', 'expert', 87.87],
  ['ВК-301', 'bk', 'p12', 'expert', 67.25], ['ВК-302', 'bk', 'p17', 'master', 74.25], ['ВК-303', 'bk', 'p19', 'junior', 71.37],
  ['ВХ-101', 'bh', 'p12', 'expert', 67.62], ['ВХ-102', 'bh', 'p17', 'master', 67.0],
  ['М-201', 'mb', 'p12', 'expert', 65.12],
  ['DU-401', 'du', 'p12', 'expert', 72.62], ['DU-404', 'du', 'p8', 'junior', 14.12], ['DU-405', 'du', 'p4', 'junior', 21.5],
];

// Реальные оценки ВК-303 (порядок значений — как критерии шаблона browColor).
const REAL = {
  'ВК-303': {
    j2: { v: [3, 4, 3.5, 3, 6, 2, 2, 2, 2, 2, 10, 5, 4, 5, 5], pen: 0, comment: 'Оценки снижены за отсутствие техники окрашивания. Модель выбрали с недавней коррекцией, поэтому архитектуры я тоже не увидела. Замечания по чистоте: много пуха и волосков. Окрашивание слабое. Если останутся вопросы, напишите, я всё расскажу.' },
    j3: { v: [2, 2, 4, 2, 6, 3, 3, 3, 3, 3, 15, 5, 5, 5, 10], pen: 0, comment: 'Спасибо за работу.' },
    j4: { v: [3, 3, 4, 3, 8, 2, 2, 3, 3, 3, 13, 10, 4, 10, 8], pen: -2, comment: 'Плохое качество фотографий, очень тяжело объективно оценить. Отпечаток отсутствует по верхней части левой брови. Волоски вокруг формы убраны плохо, форма недоработана. В начале и поверх бровей нет отпечатка. Краснота после воска или щипания.' },
    j1: { v: [2, 2, 3, 1, 7, 3, 3, 3, 3, 3, 13, 10, 6, 10, 10], pen: 0, comment: 'Удачная модель, но совсем лёгкая для чемпионата. По колористике всё отлично, по оформлению есть недочёты, особенно в правой брови недощипано. Общее впечатление очень хорошее. В следующий раз берите «заросшую» модель со светлыми волосками, чтобы было видно фронт работы и сложность. Вы молодец!' },
  },
};

const COMMENTS = {
  lash: {
    high: ['Сильная работа: чистое исполнение, симметрия выдержана. Для максимума не хватило проработки внутренних углов.', 'Отличный результат, моделирование подобрано точно под модель. Обратите внимание на равномерность отступа.'],
    mid: ['Хорошая база, но переходы длин заметны и направление местами сбивается.', 'Аккуратно, но заметны склейки во внешних углах. Проверяйте работу пинцетом перед съёмкой.'],
    low: ['Много технических ошибок: отступ неравномерный, есть склейки. Рекомендую потренировать базу.', 'Фото не позволяют оценить часть критериев: не хватает ракурсов. По видимым — работа требует доработки.'],
  },
  lami: {
    high: ['Изгиб ровный, ресницы разделены, окрашивание равномерное. Отличная работа.', 'Красивый завиток и чистая межресничка. Небольшая разница изгиба на внешних углах.'],
    mid: ['Хороший результат, но есть перекрещивания на внешнем угле. Следите за параллельностью на валике.', 'Окрашивание неравномерное у корней. Изгиб подобран удачно.'],
    low: ['Заломы кончиков и «сосульки», изгиб несимметричный.', 'Остатки состава на ресницах, ресницы не разделены. Нужна доработка техники.'],
  },
  brows: {
    high: ['Чистая архитектура, цвет подобран точно. До максимума — мягче растяжка от начала к хвосту.', 'Очень аккуратная работа, симметрия выдержана. Небольшой пушок над хвостом левой брови.'],
    mid: ['Форма подходит модели, но остались волоски вне контура. Растяжку цвета стоит сделать мягче.', 'Модель простая для чемпионата. Берите более «заросшую» модель, чтобы был виден объём работы.'],
    low: ['Форма не выстроена: начало и хвосты несимметричны, окрашивание слабое.', 'По фото тяжело оценить работу: мутные снимки, нет крупного плана каждой брови.'],
  },
};

// Кто ещё не закончил — чтобы в демо было что оценивать и о чём напоминать.
const SKIP = { j1: ['ВК-301', 'ВХ-101'] };
const SKIP_ALL = ['j9'];
const DRAFT = { j1: ['ВК-302'], j6: ['801', '802'] };
const WIDE_SPREAD = ['209'];

const PRIZES = [
  ['108', 'j5'], ['506', 'j7'], ['306', 'j7'], ['LM-103', 'j10'], ['210', 'j6'], ['208', 'j8'], ['LM-402', 'j3'], ['801', 'j9'], ['ВК-302', 'j1'],
];

function rngFor(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function genValues(criteria, p, pen, rng) {
  const max = criteria.reduce((a, x) => a + x.max, 0);
  const want = Math.max(0, Math.min(max, Math.round(p * max) - pen));
  const v = {};
  let tot = 0;
  for (const x of criteria) {
    const val = Math.round(x.max * Math.min(1, Math.max(0, p + (rng() - 0.5) * 0.3)));
    v[x.id] = val;
    tot += val;
  }
  let guard = 3000;
  while (tot !== want && guard-- > 0) {
    const x = criteria[Math.floor(rng() * criteria.length)];
    if (tot < want && v[x.id] < x.max) { v[x.id]++; tot++; } else if (tot > want && v[x.id] > 0) { v[x.id]--; tot--; }
  }
  return v;
}

const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const shortName = (name) => { const [a, b] = name.split(/\s+/); return b ? `${a} ${b[0]}.` : a; };

export function seed() {
  const base = Date.parse('2026-10-20T10:00:00Z');
  const nominations = NOMS.map(([id, block, name, prefix, tpl]) => {
    const t = TEMPLATES[tpl];
    return {
      id, block, name, prefix, template: tpl,
      criteria: JSON.parse(JSON.stringify(t.criteria)),
      penaltyMax: t.penaltyMax, penaltyHint: t.penaltyHint,
      photos: [...t.photos],
      videos: [...DEFAULT_VIDEOS],
      judgeIds: [...JUDGES_BY_BLOCK[block]],
      confirmed: tpl === 'browColor',
    };
  });
  const nomMap = Object.fromEntries(nominations.map((n) => [n.id, n]));

  const works = WORKS.map(([code, nom, pid, cat]) => ({ code, nom, pid, cat, override: null }));

  const sheets = {};
  for (const [code, nomId, , , pctPrev] of WORKS) {
    const nom = nomMap[nomId];
    const rng = rngFor(code);
    const spread = WIDE_SPREAD.includes(code) ? 0.55 : 0.12;
    const offs = nom.judgeIds.map(() => (rng() - 0.5) * spread);
    const mean = offs.reduce((a, b) => a + b, 0) / offs.length;
    sheets[code] = {};
    nom.judgeIds.forEach((jid, i) => {
      if (SKIP[jid]?.includes(code) || SKIP_ALL.includes(jid)) return;
      const real = REAL[code]?.[jid];
      const at = base + Math.floor(rng() * 3 * 86400000);
      if (real) {
        const v = {};
        nom.criteria.forEach((x, k) => { v[x.id] = real.v[k]; });
        sheets[code][jid] = { v, pen: real.pen, comment: real.comment, status: 'sent', at };
        return;
      }
      const p = Math.min(0.99, Math.max(0.03, pctPrev / 100 + offs[i] - mean));
      const pen = p < 0.62 && rng() < 0.5 ? -(1 + Math.floor(rng() * 2)) : 0;
      const v = genValues(nom.criteria, p, pen, rng);
      const band = p >= 0.8 ? 'high' : p >= 0.65 ? 'mid' : 'low';
      const comment = COMMENTS[nom.block][band][Math.floor(rng() * 2)];
      if (DRAFT[jid]?.includes(code)) {
        const keep = Math.ceil(nom.criteria.length * 0.6);
        const dv = {};
        nom.criteria.slice(0, keep).forEach((x) => { dv[x.id] = v[x.id]; });
        sheets[code][jid] = { v: dv, pen: 0, comment: '', status: 'draft', at };
      } else {
        sheets[code][jid] = { v, pen, comment, status: 'sent', at };
      }
    });
  }

  return {
    version: VERSION,
    session: null,
    championship: {
      name: 'Lash & Brow Cup 2026',
      short: 'LB',
      langs: ['es'], // языки сверх русского и английского, которые подключил организатор
      stage: 'judging',
      logo: null,
      about: 'Международный онлайн-чемпионат по наращиванию и ламинированию ресниц и оформлению бровей. Участвуйте из любой точки мира: нужны только фото работы по ракурсам регламента. Работы оценивают независимые судьи, каждый оставляет развёрнутый комментарий.',
      contact: '@lashbrowcup',
      theme: { preset: 'berry', brand: null, cta: null, bg: 'theme' },
      ...demoDates('judging'), // submitUntil, deadline, announce — в виде ГГГГ-ММ-ДД[TЧЧ:ММ], показываются через when() из ui.js
      acceptClosed: '15 октября',
      // формат: онлайн (участники загружают фото) или офлайн (работы делают в зале в день чемпионата)
      format: 'online',
      venue: { city: 'Москва', place: 'Конгресс-холл «Гранд»', address: 'ул. Примерная, 12', schedule: '09:00 Регистрация и жеребьёвка\n10:00 Наращивание ресниц\n13:30 Ламинирование и брови\n16:30 Работа жюри\n19:00 Награждение' },
      // страница чемпионата для гостей: слоган, заявки судей, показ жюри, свой сайт
      page: { tagline: 'Онлайн-чемпионат для мастеров ресниц и бровей. Судьи оценивают вслепую, каждый участник получает разбор своей работы.', judgeApps: true, showJudges: true, siteUrl: '' },
    },
    // заявки «Стать судьёй» со страницы чемпионата; имена вымышленные
    distributors: [seedDistributor()],
    directOrgs: DIRECT_ORGS,
    judgeApps: [
      { id: 'ja1', name: 'Регина Ахметова', email: 'regina@example.com', country: 'Казахстан', about: '9 лет в наращивании, тренер, судила два региональных чемпионата в 2025 году.', at: Date.now() - 86400000 },
      { id: 'ja2', name: 'Ольга Немчинова', email: 'nemchinova@example.com', country: 'Беларусь', about: 'Бровист с 2017 года, призёр Brow Battle, веду курсы по окрашиванию.', at: Date.now() - 3 * 3600000 },
    ],
    settings: {
      placeRule: 'thresholds',
      thresholds: { junior: [70, 60, 55], master: [80, 70, 60], expert: [90, 80, 70] },
      tieRule: 'shift',
      // правила по ответам эксперта — значения по умолчанию, организатор меняет их на экране «Места и правила»
      tieBreak: 'technique', // равный процент: выше та, у кого больше баллов за технику; 'share' — делят место
      rankMin: 60,
      gpMin: 3,
      gpVice: 0, // вице-Гран-при: сколько мест после Гран-при (0 — нет)
      judgeEdit: 'ask', // 'ask' — судья просит организатора открыть ведомость; 'self' — правит сам до конца судейства
      editNotice: 'auto', // кому сообщать о правке оценки организатором: 'auto' (офлайн — участнику, онлайн — никому), 'none', 'participant', 'judge'
      appeals: true, // участник может оспорить оценку
      appealDays: 3, // онлайн: сколько дней после оглашения; офлайн — сразу после оценки работы и до оглашения
    },
    blocks: BLOCKS,
    nominations,
    judges: JUDGES.map(([id, name, country], i) => ({ id, name, country, email: `${id}@lashbrowcup.example`, initials: initials(name), short: shortName(name), photo: null, ...JUDGE_ABOUT[i % JUDGE_ABOUT.length] })),
    participants: PARTICIPANTS.map(([id, name, insta, country, free, gpWorks]) => ({ id, name, insta, country, free, paid: !free && id !== 'p20', cat: id === 'p20' ? 'junior' : undefined, gpWorks, initials: initials(name) })),
    works,
    sheets,
    prizes: PRIZES.map(([code, judgeId], i) => ({ id: 'pr' + (i + 1), code, judgeId })),
    tenants: [
      { id: 't1', real: true, name: 'Lash & Brow Cup 2026', slug: 'lashbrowcup', orgName: 'Мария Т.', orgEmail: 'org@lashbrowcup.example', plan: 'pro', until: '31 декабря 2026', status: 'active', invite: { confirmed: true } },
      { id: 't2', name: 'Мисс Мышь 2022', slug: 'miss-mysh-2022', orgName: 'Ольга К.', orgEmail: 'olga@example.com', plan: 'start', until: '31 декабря 2022', status: 'expired', note: 'Архив: 84 работы, 9 номинаций', invite: { confirmed: true } },
      { id: 't3', name: 'Brow Battle Минск 2027', slug: 'brow-battle-minsk', orgName: 'Елена А.', orgEmail: 'elena@example.com', plan: 'start', until: 'после оплаты', status: 'draft', note: 'Организатор приглашён, ждём оплату', invite: { confirmed: false, sentAt: 1792600000000, resent: 1 } },
      { id: 't4', name: 'Nail Olymp Online', slug: 'nail-olymp', orgName: 'Дарья В.', orgEmail: 'daria@example.com', plan: 'trial', until: '15 ноября 2026', status: 'trial', note: 'Пробный период, 12 работ', invite: { confirmed: true } },
    ],
    audit: [],
    appeals: [],
    editRequests: [],
  };
}
