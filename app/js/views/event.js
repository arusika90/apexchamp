// Страница чемпионата для гостя: собирается сама из настроек организатора.
// До оглашения — афиша: сроки, обратный отсчёт, номинации, судьи, «Участвовать» и «Стать судьёй».
// После оглашения — витрина итогов: Гран-при, победители номинаций; полная таблица идёт ниже (views/results.js).
import { st, ui, worksOfNom } from '../store.js';
import { result, placeOf, grandPrixAll, judgeStats } from '../scoring.js';
import { esc, pct, num, I, catName, plural, CATEGORIES, when } from '../ui.js';
import { isUnlocked } from '../gate.js';
import { artById } from '../hero-art.js';

const submitted = (w) => (w.status || 'submitted') === 'submitted';
const icon = (svg, size = 22) => svg.replace('<svg', `<svg width="${size}" height="${size}"`);
// picture — что стоит в шапке: 'none', готовая картинка (её id из hero-art.js) или 'photo' — своё фото из cover.
// coverFit — как показывать своё фото: 'side' — карточкой справа, 'full' — на весь фон под цветом чемпионата.
export const pageOf = (c) => ({ tagline: '', judgeApps: true, showJudges: true, siteUrl: '', picture: 'trophy', cover: null, coverFit: 'side', gallery: [], ...(c.page || {}) });
export const venueOf = (c) => ({ city: '', place: '', address: '', schedule: '', ...(c.venue || {}) });
const isOffline = (c) => c.format === 'offline';
const fullCover = (page) => page.picture === 'photo' && page.cover && page.coverFit === 'full';
const coverStyle = (page) => (fullCover(page) ? ` style="background-image:linear-gradient(100deg, color-mix(in srgb, var(--brand) 92%, transparent) 0%, color-mix(in srgb, var(--brand) 62%, transparent) 55%, rgba(31,31,31,.35) 100%), url('${page.cover}')"` : '');
/** Картинка в правой части шапки: своё фото карточкой или готовая картинка. */
export function heroPicture(page) {
  if (page.picture === 'photo' && page.cover) return fullCover(page) ? '' : `<div class="ev-pic"><img class="ev-photo" src="${page.cover}" alt=""></div>`;
  const art = artById(page.picture);
  return art ? `<div class="ev-pic">${art.svg()}</div>` : '';
}
function gallery(page) {
  if (!(page.gallery || []).length) return '';
  return `
    <section class="stack" style="gap:14px" data-reveal>
      <h2>Фото</h2>
      <div class="ev-gallery">${page.gallery.map((g) => `<figure class="ev-shot lift"><img src="${g.src}" alt="Фото чемпионата" loading="lazy"></figure>`).join('')}</div>
    </section>`;
}
const cabinet = () => `#/${isUnlocked() ? 'roles' : 'login'}`;

function logo(c, size = 64) {
  const r = Math.round(size * 0.28);
  return c.logo
    ? `<img src="${c.logo}" alt="" style="width:${size}px;height:${size}px;border-radius:${r}px;object-fit:cover;background:#fff">`
    : `<span class="ev-logo" style="width:${size}px;height:${size}px;border-radius:${r}px;font-size:${Math.round(size * 0.34)}px">${esc(c.short || '')}</span>`;
}

// Обратный отсчёт: цифры обновляет app.js раз в секунду по атрибуту data-countdown.
function countdown(label, iso) {
  const target = new Date(String(iso).length <= 10 ? `${iso}T12:00` : iso);
  if (!(target.getTime() > Date.now())) return '';
  const cell = (key, unit) => `<span class="ev-cd-cell"><b data-cd="${key}" data-no-i18n>–</b><span>${unit}</span></span>`;
  return `
    <div class="ev-cd" data-countdown="${target.toISOString()}" role="timer" aria-label="${esc(label)}">
      <span class="ev-cd-label">${label}</span>
      <div class="row" style="gap:8px;flex-wrap:nowrap">${cell('d', 'дн.')}${cell('h', 'ч')}${cell('m', 'мин')}${cell('s', 'сек')}</div>
    </div>`;
}

const stat = (value, label, sub, i) => `
  <section class="card kpi" data-reveal style="--d:${i * 70}ms"><span class="label">${label}</span><span class="value" data-count="${value}">${value}</span><span class="small muted">${sub}</span></section>`;

function timeline(c, stage) {
  const at = ['submission', 'judging', 'check', 'published'].indexOf(stage);
  const step = (i, title, text) => `<div class="step ${i < at ? 'done' : i === at ? 'now' : ''}"><div class="line"></div><div class="label">${i + 1}. ${title}</div><div class="small muted">${text}</div></div>`;
  if (isOffline(c)) {
    return `
    <section class="card stage" data-reveal>
      ${step(0, 'Регистрация', `до ${esc(when(c.submitUntil))} · выбор номинаций и оплата`)}
      ${step(1, 'День чемпионата', `${esc(when(c.deadline))} · работы выполняются в зале`)}
      ${step(2, 'Судейство', 'в тот же день · судьи видят только номера работ')}
      ${step(3, 'Награждение', `${esc(when(c.announce))} · места, Гран-при, комментарии судей`)}
    </section>`;
  }
  return `
    <section class="card stage" data-reveal>
      ${step(0, 'Приём работ', `до ${esc(when(c.submitUntil))} · фото по ракурсам регламента`)}
      ${step(1, 'Судейство', `до ${esc(when(c.deadline))} · судьи видят только номера работ`)}
      ${step(2, 'Проверка', 'разброс оценок, места, Гран-при')}
      ${step(3, 'Оглашение', `${esc(when(c.announce))} · проценты, места, комментарии судей`)}
    </section>`;
}

// Офлайн: где и когда, расписание дня.
function venueCard(c) {
  const v = venueOf(c);
  const items = String(v.schedule || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(\d{1,2}[:.]\d{2})\s+(.*)$/); return m ? [m[1], m[2]] : ['', x]; });
  return `
    <section class="card dark stack" style="gap:12px" data-reveal>
      <h3 style="color:#fff">Где и когда</h3>
      <div class="col" style="gap:2px"><b style="font-size:20px">${esc(when(c.deadline))}</b><span class="small muted" data-no-i18n>${[v.city, v.place].filter(Boolean).map(esc).join(' · ')}</span>${v.address ? `<span class="xs muted" data-no-i18n>${esc(v.address)}</span>` : ''}</div>
      ${items.length ? `<div class="sep" style="background:rgba(255,255,255,.12)"></div>
      <div class="col" style="gap:8px">${items.map(([time, text]) => `<div class="row" style="gap:12px;flex-wrap:nowrap;align-items:baseline"><b class="num" style="min-width:48px" data-no-i18n>${esc(time)}</b><span class="small" data-no-i18n>${esc(text)}</span></div>`).join('')}</div>` : ''}
    </section>`;
}

const BLOCK_ICON = [I.lash, I.star, I.palette, I.trophy];

function nominations() {
  const s = st();
  return `
    <section class="stack" style="gap:14px" data-reveal>
      <div class="row-between"><h2>Номинации</h2><span class="small muted">Категории: ${CATEGORIES.map((x) => x.name.toLowerCase()).join(', ')} (места отдельно в каждой)</span></div>
      ${s.blocks.map((b, bi) => `
        <div class="col" style="gap:10px">
          <b class="small muted" style="text-transform:uppercase;letter-spacing:.4px">${esc(b.name)}</b>
          <div class="ev-noms">
            ${s.nominations.filter((n) => n.block === b.id).map((n) => {
              const count = worksOfNom(n.id).filter(submitted).length;
              const max = n.criteria.reduce((a, x) => a + x.max, 0);
              return `<article class="card ev-nom lift">
                <span class="icon-sq" aria-hidden="true">${icon(BLOCK_ICON[bi % BLOCK_ICON.length])}</span>
                <b>${esc(n.name)}</b>
                <span class="xs muted">${n.criteria.length} ${plural(n.criteria.length, 'критерий', 'критерия', 'критериев')} · до ${num(max)} баллов · ${(n.photos || []).length} фото</span>
                <span class="chip peach" style="align-self:flex-start">${count} ${plural(count, 'работа', 'работы', 'работ')}</span>
              </article>`;
            }).join('')}
          </div>
        </div>`).join('')}
    </section>`;
}

function howJudged() {
  const th = st().settings.thresholds;
  const items = [
    [I.sliders, 'Критерии с баллами', 'У каждой номинации свой список критериев. Судья ставит балл по каждому, штрафы идут со знаком минус.'],
    [I.eyeOff, 'Судейство вслепую', 'Судьи видят только номер работы и фото. Имён участников и оценок друг друга они не знают.'],
    [I.chat, 'Комментарий каждому', 'Каждый судья пишет, что получилось и над чем работать. Участник читает это в кабинете после оглашения.'],
  ];
  return `
    <section class="card stack" data-reveal>
      <h2>Как оценивают</h2>
      <div class="grid-3">
        ${items.map(([ic, t, d]) => `<div class="col ev-how"><span class="icon-sq" aria-hidden="true">${icon(ic)}</span><b>${t}</b><span class="small muted">${d}</span></div>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:1.3fr repeat(3,1fr);gap:6px;max-width:440px" class="small">
        <span></span><b class="muted">1 место</b><b class="muted">2 место</b><b class="muted">3 место</b>
        ${CATEGORIES.map((cat) => `<b>${cat.name}</b>${(th[cat.id] || []).map((x) => `<span>от ${num(x)} %</span>`).join('')}`).join('')}
      </div>
      <p class="xs muted">Средний процент: баллы всех судей, делённые на максимум. Место даётся, если процент не ниже порога категории; место может остаться пустым.</p>
    </section>`;
}

// Во время судейства гость видит, как оно идёт, — без единой оценки.
function judgingLive() {
  const s = st();
  let total = 0;
  let sent = 0;
  for (const j of s.judges) { const x = judgeStats(j.id); total += x.assigned - x.recused; sent += x.sent; }
  const share = total ? Math.round((sent / total) * 100) : 0;
  return `
    <section class="card stack" style="gap:12px" data-reveal>
      <div class="row-between"><h2><span class="live-dot" style="background:var(--brand);margin-right:10px"></span>Судейство идёт</h2><b style="font-size:28px" class="num"><span data-count="${share}">${share}</span> %</b></div>
      <div class="bar brand"><i style="width:${share}%"></i></div>
      <p class="small muted">Судьи отправили ${sent} из ${total} оценок. Проценты и места закрыты до оглашения ${esc(when(s.championship.announce))}. Свои оценки и комментарии судей участник видит в кабинете по мере судейства.</p>
    </section>`;
}

function faq(c, stage, page) {
  const q = [
    ['Кто увидит моё имя?', 'Только оргкомитет. Судьи и гости видят номер работы. В открытой таблице имён нет, кроме обладателей Гран-при.'],
    ['Сколько работ можно подать?', c.format === 'offline' ? 'В каждой номинации одна работа. Номинаций можно выбрать несколько; Гран-при считается по призовым работам внутри направления.' : 'Сколько хотите: номинаций можно выбрать несколько, и в одной номинации можно подать больше одной работы. Гран-при считается по призовым работам внутри направления.'],
    ['Когда я узнаю результат?', `В день оглашения, ${esc(when(c.announce))}: в кабинете появятся проценты, места и комментарии каждого судьи.`],
    ['Что нужно для участия?', 'Зарегистрироваться, выбрать номинации и загрузить фото по ракурсам регламента. Модель должна быть согласна на публикацию фото.'],
  ];
  if (page.judgeApps) q.push(['Как стать судьёй?', 'Оставьте заявку внизу страницы. Оргкомитет посмотрит ваш опыт и пришлёт приглашение со ссылкой в кабинет судьи.']);
  if (stage !== 'submission') q[3] = ['Можно ли ещё подать работу?', 'Приём работ закрыт. Следите за страницей: после оглашения здесь появится таблица результатов.'];
  return `
    <section class="card stack" style="gap:6px" data-reveal>
      <h2 style="margin-bottom:8px">Частые вопросы</h2>
      ${q.map(([t, d]) => `<details class="ev-faq"><summary>${t}</summary><p class="small muted">${d}</p></details>`).join('')}
    </section>`;
}

/** Портрет судьи: фото или инициалы. */
export const judgeFace = (j, cls = '') => (j.photo
  ? `<img class="ev-face ${cls}" src="${j.photo}" alt="" loading="lazy">`
  : `<span class="ev-face ${cls}" aria-hidden="true">${esc(j.initials)}</span>`);

// Жюри: фото, страна, регалии; описание раскрывается по нажатию.
function judgesSection() {
  const s = st();
  return `
    <section class="stack" style="gap:14px" data-reveal>
      <div class="row-between"><h2>Жюри</h2><span class="small muted">${s.judges.length} ${plural(s.judges.length, 'судья', 'судьи', 'судей')} · оценивают вслепую</span></div>
      <div class="ev-jury">
        ${s.judges.map((j) => `
          <details class="card ev-juror lift">
            <summary>
              ${judgeFace(j, 'lg')}
              <b>${esc(j.name)}</b>
              <span class="xs muted">${esc(j.country || '')}</span>
              ${j.title ? `<span class="small" data-no-i18n>${esc(j.title)}</span>` : ''}
              ${j.bio ? '<span class="xs ev-more">Подробнее</span>' : ''}
            </summary>
            ${j.bio ? `<p class="small muted" data-no-i18n>${esc(j.bio)}</p>` : ''}
          </details>`).join('')}
      </div>
    </section>`;
}

function judgeApply() {
  if (ui.judgeApplied) {
    return `
    <section class="card peach stack" style="gap:8px" id="judge-apply">
      <h3>Заявка отправлена</h3>
      <p class="small">Оргкомитет посмотрит её и пришлёт приглашение на почту. Обычно это занимает день-два.</p>
    </section>`;
  }
  return `
    <form class="card stack" style="gap:12px" data-form="judge-apply" id="judge-apply" data-reveal>
      <div class="col" style="gap:4px"><h3>Стать судьёй</h3><span class="small muted">Вы тренер, призёр чемпионатов или практикующий эксперт? Расскажите о себе, и оргкомитет пригласит в состав жюри.</span></div>
      <div class="field"><label for="ja-name">Имя и фамилия</label><input id="ja-name" name="name" class="input" required></div>
      <div class="field"><label for="ja-email">Почта</label><input id="ja-email" name="email" class="input" type="email" required></div>
      <div class="field"><label for="ja-country">Страна</label><input id="ja-country" name="country" class="input"></div>
      <div class="field"><label for="ja-about">Опыт и регалии</label><textarea id="ja-about" name="about" class="input" style="min-height:90px" required placeholder="Сколько лет в профессии, где судили, призовые места, ссылка на работы"></textarea></div>
      <button class="btn primary" type="submit">Отправить заявку</button>
    </form>`;
}

function participateCard(c, stage) {
  const open = stage === 'submission';
  const off = isOffline(c);
  const steps = off
    ? ['Зарегистрируйтесь и выберите номинации', 'Приезжайте в день чемпионата с моделью, номер работы получите на месте', 'После награждения читайте оценки и комментарии судей в кабинете']
    : ['Зарегистрируйтесь, это займёт минуту', 'Выберите номинации и загрузите фото по ракурсам', 'В день оглашения читайте оценки и комментарии судей'];
  return `
    <section class="card peach stack" style="gap:12px" data-reveal>
      <h3>${open ? 'Как участвовать' : off ? 'Регистрация закрыта' : 'Приём работ закрыт'}</h3>
      ${open ? `<ol class="ev-steps">${steps.map((x) => `<li class="small">${x}</li>`).join('')}</ol>
        <a class="btn primary" href="#/register">Участвовать</a>
        <a class="small" href="${cabinet()}">Уже зарегистрированы? Войти</a>`
    : `<p class="small">${off ? `Регистрация шла до ${esc(when(c.submitUntil))}. Если вы участник, ваши номинации и номера работ видны в кабинете.` : `Работы принимались до ${esc(when(c.submitUntil))}. Если вы участник, в кабинете видно, что ваши работы на оценке.`}</p>
        <a class="btn primary" href="${cabinet()}">Войти в кабинет</a>`}
      ${c.contact ? `<span class="xs muted">Вопросы оргкомитету: <b>${esc(c.contact)}</b></span>` : ''}
    </section>`;
}

function prizesInfo() {
  return `
    <section class="card dark stack" style="gap:10px" data-reveal>
      <span class="row" style="gap:10px">${icon(I.trophy, 24)}<h3 style="color:#fff">Гран-при</h3></span>
      <p class="small muted">Отдельно в каждом направлении: сумма процентов призовых работ участника. Определяется, если претендентов не меньше ${st().settings.gpMin}.</p>
      <div class="sep" style="background:rgba(255,255,255,.12)"></div>
      <span class="row" style="gap:10px">${icon(I.star, 22)}<h3 style="color:#fff;font-size:17px">Спец-призы судей</h3></span>
      <p class="small muted">Каждый судья может отметить работу, которая впечатлила лично его.</p>
    </section>`;
}

/** Афиша чемпионата: до оглашения итогов. */
export function before() {
  const s = st();
  const c = s.championship;
  const page = pageOf(c);
  const stage = c.stage === 'submission' ? 'submission' : 'judging';
  const works = s.works.filter(submitted).length;
  const countries = new Set(s.participants.map((p) => p.country).filter(Boolean)).size;
  const off = isOffline(c);
  const cd = stage === 'submission' ? (off ? countdown('До чемпионата', c.deadline) : countdown('До конца приёма работ', c.submitUntil)) : countdown(off ? 'До награждения' : 'До оглашения итогов', c.announce);
  const chip = off
    ? (stage === 'submission' ? `Идёт регистрация · до ${esc(when(c.submitUntil))}` : `Чемпионат идёт · награждение ${esc(when(c.announce))}`)
    : (stage === 'submission' ? `Идёт приём работ · до ${esc(when(c.submitUntil))}` : `Идёт судейство · итоги ${esc(when(c.announce))}`);
  return `
    <section class="hero ev-hero ${fullCover(page) ? 'has-cover' : ''} ${heroPicture(page) ? 'has-pic' : ''}"${coverStyle(page)}>
      <span class="land-blob b1" aria-hidden="true"></span><span class="land-blob b2" aria-hidden="true"></span>
      <div class="ev-hero-in">
        <div class="stack ev-hero-text" style="gap:18px">
          <div class="row" style="gap:14px">
            ${logo(c)}
            <span class="chip" style="background:rgba(255,255,255,.2);color:#fff"><span class="live-dot"></span>${chip}</span>
            <span class="chip" style="background:#fff;color:var(--ink)">${off ? `Офлайн${venueOf(c).city ? ` · <span data-no-i18n>${esc(venueOf(c).city)}</span>` : ''}` : 'Онлайн'}</span>
          </div>
          <h1 class="ev-title">${esc(c.name)}</h1>
          <p class="muted ev-lead">${esc(page.tagline || c.about || '')}</p>
          <div class="row" style="gap:12px">
            ${stage === 'submission' ? '<a class="btn primary" href="#/register">Участвовать</a>' : `<a class="btn primary" href="${cabinet()}">Войти в кабинет</a>`}
            ${page.judgeApps ? '<button type="button" class="btn ev-ghost" data-action="event-scroll" data-target="judge-apply">Стать судьёй</button>' : ''}
            ${page.siteUrl ? `<a class="btn ev-ghost" href="${esc(page.siteUrl)}" target="_blank" rel="noopener noreferrer">Сайт чемпионата</a>` : ''}
          </div>
          ${heroPicture(page) ? cd : ''}
        </div>
        ${heroPicture(page) || cd}
      </div>
    </section>

    <div class="grid-4">
      ${stat(s.nominations.length, 'Номинаций', `в ${s.blocks.length} ${plural(s.blocks.length, 'направлении', 'направлениях', 'направлениях')}`, 0)}
      ${stat(works, off ? 'Работ заявлено' : 'Работ подано', stage === 'submission' ? (off ? 'регистрация ещё идёт' : 'приём ещё идёт') : (off ? 'регистрация закрыта' : 'приём закрыт'), 1)}
      ${stat(countries, plural(countries, 'Страна', 'Страны', 'Стран'), off ? 'откуда приедут участники' : 'участники онлайн', 2)}
      ${stat(s.judges.length, 'Судей', 'оценивают вслепую', 3)}
    </div>

    ${timeline(c, stage)}

    <div class="two-col">
      <div class="main stack">
        ${stage === 'judging' ? judgingLive() : ''}
        ${nominations()}
        ${page.showJudges ? judgesSection() : ''}
        ${gallery(page)}
        ${howJudged()}
        ${page.tagline && c.about ? `<section class="card stack" data-reveal><h2>О чемпионате</h2><p style="white-space:pre-wrap">${esc(c.about)}</p></section>` : ''}
        ${faq(c, stage, page)}
      </div>
      <aside class="side">
        ${off ? venueCard(c) : ''}
        ${participateCard(c, stage)}
        ${prizesInfo()}
        ${page.judgeApps ? judgeApply() : ''}
      </aside>
    </div>`;
}

/** Витрина итогов: шапка, Гран-при и победители номинаций. Полную таблицу добавляет views/results.js. */
export function after() {
  const s = st();
  const c = s.championship;
  const works = s.works.filter(submitted).map((w) => ({ w, r: result(w), place: placeOf(w).place }));
  const prized = works.filter((x) => x.place >= 1 && x.place <= 3).length;
  const countries = new Set(s.participants.map((p) => p.country).filter(Boolean)).size;
  const announced = new Date(`${String(c.announce).slice(0, 10)}T00:00`).getTime() <= Date.now();
  const gp = grandPrixAll().filter((g) => g.awarded).map((g) => ({ g, win: g.rows.find((r) => r.title === 'gp') })).filter((x) => x.win);
  const winners = s.nominations.map((n) => ({
    n, first: works.filter((x) => x.w.nom === n.id && x.place === 1).sort((a, b) => CATEGORIES.findIndex((k) => k.id === a.w.cat) - CATEGORIES.findIndex((k) => k.id === b.w.cat)),
  })).filter((x) => x.first.length);
  return `
    <section class="hero ev-hero ev-after ${fullCover(pageOf(c)) ? 'has-cover' : ''} ${heroPicture(pageOf(c)) ? 'has-pic' : ''}"${coverStyle(pageOf(c))}>
      <span class="land-blob b1" aria-hidden="true"></span><span class="land-blob b2" aria-hidden="true"></span>
      ${Array.from({ length: 14 }, (_, i) => `<i class="ev-confetti" style="left:${4 + i * 7}%;--k:${i}" aria-hidden="true"></i>`).join('')}
      <div class="ev-hero-in">
        <div class="stack ev-hero-text" style="gap:18px">
          <div class="row" style="gap:14px">
            ${logo(c)}
            <span class="chip" style="background:rgba(255,255,255,.2);color:#fff">${icon(I.trophy, 16)}Итоги объявлены${announced ? ` ${esc(when(c.announce))}` : ''}</span>
          </div>
          <h1 class="ev-title">${esc(c.name)}</h1>
          <p class="muted ev-lead">Спасибо участникам и судьям. Ниже обладатели Гран-при, победители номинаций и полная таблица по номерам работ.</p>
          <div class="row" style="gap:12px">
            <button type="button" class="btn primary" data-action="event-scroll" data-target="results-table">Смотреть таблицу</button>
            ${s.session ? '' : `<a class="btn ev-ghost" href="${cabinet()}">Мои оценки и комментарии</a>`}
          </div>
        </div>
        ${heroPicture(pageOf(c))}
      </div>
    </section>

    <div class="grid-4">
      ${stat(works.length, 'Работ оценено', `в ${s.nominations.length} ${plural(s.nominations.length, 'номинации', 'номинациях', 'номинациях')}`, 0)}
      ${stat(prized, 'Призовых мест', 'по порогам категорий', 1)}
      ${stat(s.judges.length, 'Судей', 'оценивали вслепую', 2)}
      ${stat(countries, plural(countries, 'Страна', 'Страны', 'Стран'), 'участники онлайн', 3)}
    </div>

    ${gp.length ? `
    <section class="stack" style="gap:14px">
      <h2>Гран-при</h2>
      <div class="ev-gp">
        ${gp.map(({ g, win }, i) => `
          <article class="card dark ev-gp-card" data-reveal style="--d:${i * 90}ms">
            <span class="ev-gp-cup" aria-hidden="true">${icon(I.trophy, 30)}</span>
            <span class="xs" style="text-transform:uppercase;letter-spacing:.5px;opacity:.7">${esc(g.block?.name || '')}</span>
            <b class="ev-gp-name">${esc(win.p.name)}</b>
            <div class="row" style="gap:6px">${win.works.map((code, k) => `<span class="chip ev-gp-work"><b>${esc(code)}</b> ${pct(win.pcts[k])}</span>`).join('')}</div>
          </article>`).join('')}
      </div>
    </section>` : ''}

    ${gallery(pageOf(c))}

    ${winners.length ? `
    <section class="stack" style="gap:14px">
      <div class="row-between"><h2>Победители номинаций</h2><span class="small muted">первые места по категориям · работы под номерами</span></div>
      <div class="ev-noms">
        ${winners.map(({ n, first }, i) => `
          <article class="card ev-nom" data-reveal style="--d:${(i % 4) * 60}ms">
            <b>${esc(n.name)}</b>
            ${first.map((x) => `<div class="row" style="gap:10px;flex-wrap:nowrap"><span class="place p1">1</span><div class="col" style="gap:0"><b class="work" style="white-space:nowrap">${esc(x.w.code)}</b><span class="xs muted">${catName(x.w.cat)} · <b>${pct(x.r.pct)}</b></span></div></div>`).join('')}
          </article>`).join('')}
      </div>
    </section>` : ''}`;
}
