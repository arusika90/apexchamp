// Кабинет организатора: видит и правит всё.
import { st, ui, save, nomById, workByCode, judgeById, partById, nomOf, worksOfNom, liveWorks, blockName, sheetOf, addParticipant, addJudge, updateJudge, resendInvite, addWork } from '../store.js';
import { result, placeOf, maxOf, sheetTotal, filledCount, groupsOf, judgeStats, progress, placeSummary, grandPrixAll, judgesOfCrit, critsOf, isSplit } from '../scoring.js';
import { esc, pct, num, parseNum, confirmTwice, isEmail, I, href, toast, catName, bar, placeChip, plural, rerender, dateTime, CATEGORIES, tableToolbar, inviteChip, gpBlocksCard, when } from '../ui.js';
import { editNoticeTo, appealsOf, openRequests, openAppeals } from '../rules.js';
import { shell, stageChip, langsField } from './common.js';
import { pageOf, judgeFace, venueOf } from './event.js';
import { HERO_ART } from '../hero-art.js';
import { TARIFFS, FORMATS, PLAN_IDS, rub, price, minimum } from '../tariffs.js';
import { THEMES, BACKGROUNDS, themeVars } from '../theme.js';
import { render as setupView } from './setup.js';
import { TEMPLATE_NAMES } from '../data.js';

const pubBtn = () => (st().championship.stage === 'published'
  ? '<button class="btn" data-action="stage-ask" data-stage="judging">Снять итоги с публикации</button>'
  : '<button class="btn primary" data-action="stage-ask" data-stage="published">Опубликовать итоги</button>');

// ---------- Обзор ----------
// Стоимость чемпионата для организатора: тариф и формат, размер сейчас, сумма на эту минуту и что будет дальше.
// Онлайн считается по поданным работам, офлайн — по участникам. После закрытия приёма сумма фиксируется.
function costCard() {
  const s = st();
  const c = s.championship;
  const plan = TARIFFS[c.plan] ? c.plan : 'full';
  const format = c.format === 'offline' ? 'offline' : 'online';
  const t = TARIFFS[plan][format];
  const units = format === 'offline' ? s.participants.length : s.works.filter((w) => (w.status || 'submitted') === 'submitted').length;
  const now = price(plan, format, units);
  const fixed = c.stage === 'judging' || c.stage === 'published';
  const step = 20;
  const word = (n) => plural(n, ...FORMATS[format].units);
  const atMin = now === t.min;
  const covered = Math.floor(t.min / t.rate); // сколько работ или участников покрывает минимум
  return `
    <section class="card stack" style="gap:12px">
      <div class="row-between"><h3>Стоимость чемпионата</h3><span class="chip ${format === 'offline' ? 'dark' : ''}">${FORMATS[format].name}</span></div>
      <div class="col" style="gap:2px">
        <span class="value" style="font-size:30px;font-weight:800">${money(now)}</span>
        <span class="small muted">${fixed ? 'итог зафиксирован после закрытия приёма' : 'на эту минуту'} · ${units} ${word(units)}</span>
      </div>
      <div class="col small" style="gap:6px">
        <div class="row-between"><span class="muted">Тариф</span><b>${TARIFFS[plan].name}</b></div>
        <div class="row-between"><span class="muted">Ставка</span><span>${money(t.rate)} ${FORMATS[format].unit}</span></div>
        <div class="row-between"><span class="muted">Минимум</span><span>${money(t.min)}</span></div>
      </div>
      ${fixed ? '' : `<p class="xs muted">${atMin ? `Пока действует минимум: он покрывает до ${covered} ${word(covered)}. Дальше ${money(t.rate)} ${format === 'offline' ? 'за каждого участника' : 'за каждую работу'}.` : `Ещё ${step} ${word(step)}: ${money(price(plan, format, units + step))}.`} Окончательная сумма считается по числу ${format === 'offline' ? 'участников к началу события' : 'работ к закрытию приёма'}.</p>`}
      <div class="field"><label for="cost-plan">Сменить тариф</label>
        <select id="cost-plan" class="input s" data-change="champ-plan" ${fixed ? 'disabled' : ''}>${PLAN_IDS.map((id) => `<option value="${id}" ${id === plan ? 'selected' : ''}>${TARIFFS[id].name} · ${rub(price(id, format, units))}</option>`).join('')}</select>
        <span class="xs muted">${fixed ? 'Тариф меняется только до закрытия приёма.' : 'Цена в списке указана для вашего чемпионата сейчас.'} <a href="#/pricing">Что входит в тарифы</a></span>
      </div>
    </section>`;
}
const money = (n) => `<span data-no-i18n style="white-space:nowrap">${rub(n)}</span>`;

export function dashboard() {
  const s = st();
  if (s.championship.stage === 'setup') return setupView();
  const c = s.championship;
  const pub = c.stage === 'published';
  const pr = progress();
  const jst = s.judges.map((j) => ({ j, ...judgeStats(j.id) })).filter((x) => x.assigned > 0);
  const unfinished = jst.filter((x) => x.left > 0);
  const recusals = liveWorks().flatMap((w) => Object.entries(s.sheets[w.code] || {}).filter(([, sh]) => sh.status === 'recused').map(([jid]) => ({ w, j: judgeById(jid) })));
  const spread = liveWorks().map((w) => ({ w, r: result(w) })).filter((x) => x.r.sent >= 2 && x.r.spread > 0.25);
  const countries = new Set(s.participants.map((p) => p.country).filter(Boolean)).size;
  const step = (label, text, cls) => `<div class="step ${cls}"><div class="line"></div><div class="label">${label}</div><div class="small muted">${text}</div></div>`;

  const nomRows = s.nominations.map((n) => {
    const p = progress(n.id);
    const works = worksOfNom(n.id).length;
    const notStarted = n.judgeIds.filter((jid) => worksOfNom(n.id).every((w) => !sheetOf(w.code, jid))).length;
    const status = p.frac >= 1
      ? `<span class="chip ok">${I.check.replace('<svg', '<svg width="14" height="14"')}Готово</span>`
      : notStarted
        ? `<span class="chip warn">${notStarted} ${plural(notStarted, 'судья не начал', 'судьи не начали', 'судей не начали')}</span>`
        : `<span class="small muted">${Math.round(p.frac * 100)} %</span>`;
    return `<tr>
      <td><a class="b" style="color:var(--ink)" href="${href('org', 'nomination', n.id)}">${esc(n.name)}</a> <span class="muted small">· ${esc(n.prefix)}</span></td>
      <td class="num">${works}</td><td class="num">${n.judgeIds.length}</td>
      <td style="min-width:140px">${bar(p.frac, p.frac >= 1 ? 'ok' : 'warn')}</td><td>${status}</td></tr>`;
  }).join('');

  const body = `
    <div class="page-head">
      <div class="col" style="gap:10px">
        <h1>${esc(c.name)}</h1>
        <div class="row">${stageChip()}<span class="small muted">${pub ? `оглашение ${esc(when(c.announce))}` : `до ${esc(when(c.stage === 'submission' ? c.submitUntil : c.deadline))}`}</span></div>
      </div>
      <div class="row"><a class="btn" href="#/org/places">${I.trophy}<span>Места и Гран-при</span></a>${c.stage === 'submission' ? '<button class="btn primary" data-action="stage-ask" data-stage="judging">Закрыть приём и открыть судейство</button>' : pubBtn()}</div>
    </div>

    <section class="card stage">
      ${step('Приём работ', c.stage === 'submission' ? `Идёт до ${esc(when(c.submitUntil))} · ${s.works.filter((w) => (w.status || 'submitted') === 'submitted').length} подано` : `Закрыт · ${liveWorks().length} ${plural(liveWorks().length, 'работа', 'работы', 'работ')}`, c.stage === 'submission' ? 'now' : 'done')}
      ${step('Судейство', pub ? 'Завершено' : c.stage === 'submission' ? 'После закрытия приёма' : `Идёт · отправлено ${Math.round(pr.frac * 100)} %`, pub ? 'done' : c.stage === 'judging' ? 'now' : '')}
      ${step('Проверка', 'Разброс оценок, места, Гран-при', pub ? 'done' : c.stage === 'judging' && pr.frac >= 1 ? 'now' : '')}
      ${step('Оглашение', pub ? 'Итоги опубликованы' : esc(when(c.announce)), pub ? 'done' : '')}
    </section>

    <div class="grid-4">
      <section class="card kpi"><span class="label">Работ</span><span class="value">${liveWorks().length}</span><span class="small muted">в ${s.nominations.length} номинациях</span></section>
      <section class="card kpi"><span class="label">Оценки отправлены</span><span class="value">${Math.round(pr.frac * 100)} %</span><div class="mt-8">${bar(pr.frac, 'ok')}</div></section>
      <section class="card kpi"><span class="label">Судей</span><span class="value">${jst.length}</span><span class="small" style="color:${unfinished.length ? 'var(--brand-ink)' : 'var(--ok)'};font-weight:700">${unfinished.length ? `${unfinished.length} ещё не ${plural(unfinished.length, 'закончил', 'закончили', 'закончили')}` : 'все закончили'}</span></section>
      <section class="card kpi"><span class="label">Участников</span><span class="value">${s.participants.length}</span><span class="small muted">из ${countries} ${plural(countries, 'страны', 'стран', 'стран')}</span></section>
    </div>

    <div class="two-col">
      <section class="main card flat">
        <div class="section-title"><h3>Номинации</h3><a class="small b" href="#/org/nominations">Настроить критерии</a></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Номинация</th><th>Работ</th><th>Судей</th><th>Оценено</th><th>Статус</th></tr></thead>
          <tbody>${nomRows}</tbody>
        </table></div>
      </section>
      <aside class="side">
        ${costCard()}
        <section class="card stack" style="gap:12px">
          <h3>Требует внимания</h3>
          ${unfinished.length ? `<div class="attention">
            <b>${unfinished.length} ${plural(unfinished.length, 'судья не закончил', 'судьи не закончили', 'судей не закончили')}</b>
            <span class="small muted">${unfinished.map((x) => `${esc(x.j.short)}: ${x.left}`).join(', ')}</span>
            ${pub ? '<span class="xs muted">Итоги опубликованы: их ведомости в подсчёт не вошли.</span>' : '<button class="btn xs" style="align-self:flex-start;background:#fff" data-action="remind" data-who="all">Напомнить всем</button>'}
          </div>` : ''}
          ${spread.map(({ w, r }) => `<a class="attention" style="color:var(--ink)" href="${href('org', 'work', w.code)}">
            <b>Работа ${esc(w.code)}: большой разброс оценок</b>
            <span class="small muted">от ${num(Math.min(...r.totals))} до ${num(Math.max(...r.totals))} из ${r.max}. Посмотрите ведомости.</span>
          </a>`).join('')}
          ${openRequests().map((r) => `<a class="attention" style="color:var(--ink)" href="${href('org', 'work', r.code)}"><b><span data-no-i18n>${esc(judgeById(r.judgeId)?.short || '')}</span> просит изменить оценку</b><span class="small muted">работа ${esc(r.code)} · откройте ведомость или поправьте сами</span></a>`).join('')}
          ${openAppeals().map((a) => `<a class="attention" style="color:var(--ink)" href="${href('org', 'work', a.code)}"><b>Апелляция по работе ${esc(a.code)}</b><span class="small muted" data-no-i18n>${esc(a.text.slice(0, 90))}${a.text.length > 90 ? '…' : ''}</span></a>`).join('')}
          ${recusals.map(({ w, j }) => `<a class="attention" style="color:var(--ink)" href="${href('org', 'work', w.code)}"><b>Отвод: ${esc(j?.short || '')}</b><span class="small muted">работа ${esc(w.code)} · нужен другой судья или оценка без него</span></a>`).join('')}
          ${(() => { const up = s.participants.filter((p) => p.invite && !p.invite.confirmed).length; const uj = s.judges.filter((j) => j.invite && !j.invite.confirmed).length; return up || uj ? `<a class="attention" style="color:var(--ink)" href="#/org/${uj ? 'judges' : 'participants'}"><b>Не подтвердили приглашение</b><span class="small muted">${uj ? `${uj} ${plural(uj, 'судья', 'судьи', 'судей')}` : ''}${uj && up ? ', ' : ''}${up ? `${up} ${plural(up, 'участник', 'участника', 'участников')}` : ''} · можно отправить письмо снова</span></a>` : ''; })()}
          ${!unfinished.length && !spread.length && !recusals.length && !openRequests().length && !openAppeals().length ? '<p class="small muted">Всё в порядке.</p>' : ''}
        </section>
        <section class="card stack" style="gap:10px">
          <h3>Быстрые действия</h3>
          <a class="list-item" href="#/org/settings"><b>Название, сроки, логотип</b><span class="muted">${I.right}</span></a>
          <a class="list-item" href="#/org/participants" data-action="part-new-link"><b>Добавить участника</b><span class="muted">${I.right}</span></a>
          <a class="list-item" href="#/org/judges" data-action="judge-new-link"><b>Добавить судью</b><span class="muted">${I.right}</span></a>
          <a class="list-item" href="#/org/judges"><b>Судьи и прогресс</b><span class="muted">${I.right}</span></a>
          <a class="list-item" href="#/org/participants"><b>Участники с именами</b><span class="muted">${I.right}</span></a>
          <a class="list-item" href="#/results"><b>Предпросмотр результатов</b><span class="muted">${I.right}</span></a>
        </section>
      </aside>
    </div>`;
  return shell('org', body);
}

// ---------- Чемпионат: название, сроки, логотип ----------
export function settings() {
  const s = st();
  const c = s.championship;
  const field = (id, label, key, hint = '', req = false, type = 'text') => `<div class="field ${req ? 'req' : ''}"><label for="${id}">${label}${req ? '' : ' <span class="opt">необязательно</span>'}</label><input id="${id}" class="input" type="${type}" value="${esc(c[key] || '')}" data-change="champ-field" data-key="${key}">${hint ? `<span class="xs muted">${hint}</span>` : ''}</div>`;
  const tab = ui.settingsTab || 'main';
  const tabs = [['main', 'Основное'], ['dates', 'Сроки'], ['page', 'Страница'], ['design', 'Оформление']];
  const page = pageOf(c);
  const off = c.format === 'offline';
  const venue = venueOf(c);
  const fmt = (id, title, text) => `<button type="button" class="card stack" style="gap:6px;text-align:left;cursor:pointer;border:2px solid ${(c.format || 'online') === id ? 'var(--brand)' : 'transparent'};background:var(--fill)" data-action="champ-format" data-format="${id}" aria-pressed="${(c.format || 'online') === id}"><b style="font-size:17px">${title}</b><span class="small muted">${text}</span></button>`;
  const content = tab === 'main' ? `<div class="main stack" style="max-width:820px">
        <section class="card stack">
          <div class="col" style="gap:4px"><h3>Формат</h3><span class="small muted">От формата зависят страница чемпионата, подача работ и цена.</span></div>
          <div class="grid-2">
            ${fmt('online', 'Онлайн', 'Участники сами загружают фото работ. Судьи оценивают из дома в течение нескольких дней.')}
            ${fmt('offline', 'Офлайн', 'Работы выполняют в зале в день чемпионата. Номера выдаёте вы, судьи оценивают на месте, награждение вечером.')}
          </div>
        </section>
        <section class="card stack">
          <h3>Название</h3>
          <div class="grid-2">
            ${field('c-name', 'Название чемпионата', 'name', '', true)}
            ${field('c-short', 'Короткий код', 'short', 'До трёх букв, показывается вместо логотипа, пока его нет')}
          </div>
          <div class="field"><label for="c-about">Описание для гостей <span class="opt">необязательно</span></label><textarea id="c-about" class="input" data-change="champ-field" data-key="about">${esc(c.about || '')}</textarea><span class="xs muted">Показывается на публичной странице до оглашения итогов.</span></div>
          ${field('c-contact', 'Контакт для участников', 'contact', 'Инстаграм, телеграм или почта')}
        </section>
        <section class="card stack">
          <h3>Языки</h3>
          ${langsField()}
        </section>
      </div>` : tab === 'dates' ? `<div class="main stack" style="max-width:820px">
        <section class="card stack">
          <h3>Сроки</h3>
          <div class="grid-3">
            ${field('c-submit', off ? 'Регистрация до' : 'Приём работ до', 'submitUntil', '', true, 'datetime-local')}
            ${field('c-deadline', off ? 'День чемпионата' : 'Судейство до', 'deadline', '', true, 'datetime-local')}
            ${field('c-announce', off ? 'Награждение' : 'Оглашение', 'announce', '', true, 'date')}
          </div>
          <p class="xs muted">Даты видят участники и судьи. Этапы организатор пока переключает сам; автоматическое закрытие по дате появится вместе с сервером.</p>
        </section>
        ${off ? `<section class="card stack">
          <div class="col" style="gap:4px"><h3>Площадка и расписание</h3><span class="small muted">Показываются на странице чемпионата в блоке «Где и когда».</span></div>
          <div class="grid-3">
            <div class="field"><label for="v-city">Город</label><input id="v-city" class="input" value="${esc(venue.city)}" data-change="venue-field" data-key="city"></div>
            <div class="field"><label for="v-place">Площадка</label><input id="v-place" class="input" value="${esc(venue.place)}" data-change="venue-field" data-key="place"></div>
            <div class="field"><label for="v-address">Адрес</label><input id="v-address" class="input" value="${esc(venue.address)}" data-change="venue-field" data-key="address"></div>
          </div>
          <div class="field"><label for="v-schedule">Расписание дня</label><textarea id="v-schedule" class="input" style="min-height:130px" data-change="venue-field" data-key="schedule">${esc(venue.schedule)}</textarea><span class="xs muted">Каждый пункт с новой строки: время и что происходит.</span></div>
        </section>` : ''}
      </div>` : tab === 'page' ? `<div class="main stack" style="max-width:820px">
        <section class="card stack">
          <div class="row-between"><h3>Страница чемпионата</h3><a class="btn s" href="#/results">Открыть страницу</a></div>
          <p class="small muted">Страница собирается сама из названия, сроков, номинаций и оформления. До оглашения это афиша с кнопкой «Участвовать», а после него итоги с Гран-при и таблицей. Ссылку на неё вы даёте участникам и гостям.</p>
          <div class="field"><label for="pg-tagline">Короткая подводка <span class="opt">необязательно</span></label><input id="pg-tagline" class="input" value="${esc(page.tagline)}" data-change="page-field" data-key="tagline"><span class="xs muted">Одна-две фразы под названием. Без неё показывается описание из вкладки «Основное».</span></div>
          <label class="check"><input type="checkbox" data-change="page-toggle" data-key="judgeApps" ${page.judgeApps ? 'checked' : ''}><span>Принимать заявки «Стать судьёй»</span></label>
          <label class="check"><input type="checkbox" data-change="page-toggle" data-key="showJudges" ${page.showJudges ? 'checked' : ''}><span>Показывать состав жюри</span></label>
        </section>
        <section class="card stack">
          <div class="col" style="gap:4px"><h3>Картинка в шапке</h3><span class="small muted">Выберите готовую картинку или загрузите своё фото: зал, работа-победитель прошлого года, афиша. Готовые картинки сами подстраиваются под цвет чемпионата.</span></div>
          <div class="ev-pick">
            <button type="button" class="ev-tile ${page.picture === 'none' ? 'on' : ''}" data-action="page-picture" data-id="none" aria-pressed="${page.picture === 'none'}"><span class="ev-tile-art none">–</span><b class="xs">Без картинки</b></button>
            ${HERO_ART.map((a) => `<button type="button" class="ev-tile ${page.picture === a.id ? 'on' : ''}" data-action="page-picture" data-id="${a.id}" aria-pressed="${page.picture === a.id}"><span class="ev-tile-art">${a.svg('pick-' + a.id)}</span><b class="xs">${a.name}</b></button>`).join('')}
            ${page.cover ? `<button type="button" class="ev-tile ${page.picture === 'photo' ? 'on' : ''}" data-action="page-picture" data-id="photo" aria-pressed="${page.picture === 'photo'}"><span class="ev-tile-art photo"><img src="${page.cover}" alt=""></span><b class="xs">Своё фото</b></button>` : ''}
            <label class="ev-tile add file-btn"><span class="ev-tile-art none">${I.plus}</span><b class="xs">${page.cover ? 'Заменить фото' : 'Загрузить своё'}</b><input type="file" accept="image/png,image/jpeg,image/webp" data-change="page-cover"></label>
          </div>
          ${page.picture === 'photo' && page.cover ? `<div class="row" style="gap:12px">
            <div class="field" style="max-width:320px"><label for="pg-fit">Как показать фото</label><select id="pg-fit" class="input" data-change="page-fit"><option value="side" ${page.coverFit === 'side' ? 'selected' : ''}>Карточкой справа</option><option value="full" ${page.coverFit === 'full' ? 'selected' : ''}>На весь фон шапки</option></select></div>
            <button class="btn s ghost" data-action="page-cover-remove">Удалить фото</button>
          </div>` : ''}
        </section>
        <section class="card stack">
          <div class="row-between"><div class="col" style="gap:4px"><h3>Фотогалерея</h3><span class="small muted">До ${GALLERY_MAX} фото: работы прошлых лет, награждение, призы. Показываются на странице блоком «Фото».</span></div><span class="chip">${(page.gallery || []).length} из ${GALLERY_MAX}</span></div>
          <div class="ev-gallery">
            ${(page.gallery || []).map((g) => `<figure class="ev-shot"><img src="${g.src}" alt=""><button type="button" class="btn xs" data-action="page-photo-remove" data-id="${g.id}" aria-label="Убрать фото">${I.trash}</button></figure>`).join('')}
            ${(page.gallery || []).length < GALLERY_MAX ? `<label class="ev-shot add file-btn">${I.plus}<span class="small">Добавить фото</span><input type="file" accept="image/png,image/jpeg,image/webp" multiple data-change="page-photos"></label>` : ''}
          </div>
          <p class="xs muted">Загружайте только фото, на публикацию которых есть согласие людей в кадре. В демо картинки уменьшаются и хранятся в этом браузере.</p>
        </section>
        <section class="card stack">
          <h3>Свой сайт чемпионата</h3>
          <div class="field"><label for="pg-site">Адрес сайта <span class="opt">необязательно</span></label><input id="pg-site" class="input" type="url" placeholder="https://" value="${esc(page.siteUrl)}" data-change="page-field" data-key="siteUrl"><span class="xs muted">Если у чемпионата есть свой сайт, на странице появится кнопка «Сайт чемпионата». А на своём сайте поставьте ссылку на эту страницу: через неё идут регистрация и заявки судей.</span></div>
        </section>
      </div>` : `<div class="two-col"><div class="main stack">
        <section class="card stack">
          <div class="row-between"><h3>Оформление</h3><span class="small muted">видят судьи, участники и гости этого чемпионата</span></div>
          <div class="theme-grid">
            ${THEMES.map((th) => { const v = themeVars({ preset: th.id }); const on = (c.theme?.preset || 'berry') === th.id && !c.theme?.brand && !c.theme?.cta; return `
              <button type="button" class="theme-card ${on ? 'on' : ''}" data-action="theme-preset" data-id="${th.id}" aria-pressed="${on}">
                <span class="theme-preview" style="background:${v['--bg']}"><span style="background:${th.brand}"></span><span style="background:${th.cta}"></span><span style="background:${v['--peach']}"></span></span>
                <b class="small">${th.name}</b>
              </button>`; }).join('')}
          </div>
          <div class="grid-3">
            <div class="field"><label for="th-brand">Цвет бренда</label><div class="row" style="gap:8px"><input id="th-brand" type="color" value="${themeVars(c.theme)['--brand']}" data-change="theme-color" data-key="brand" style="width:48px;height:40px;border:0;background:none;padding:0;cursor:pointer"><span class="small muted">${themeVars(c.theme)['--brand'].toUpperCase()}</span></div></div>
            <div class="field"><label for="th-cta">Цвет кнопки</label><div class="row" style="gap:8px"><input id="th-cta" type="color" value="${themeVars(c.theme)['--cta']}" data-change="theme-color" data-key="cta" style="width:48px;height:40px;border:0;background:none;padding:0;cursor:pointer"><span class="small muted">${themeVars(c.theme)['--cta'].toUpperCase()}</span></div></div>
            <div class="field"><label for="th-bg">Подложка</label><select id="th-bg" class="input" data-change="theme-bg">${BACKGROUNDS.map((b) => `<option value="${b.id}" ${(c.theme?.bg || 'theme') === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}</select></div>
          </div>
          <div class="row" style="gap:12px">
            <span class="btn primary" style="pointer-events:none">Так выглядит главная кнопка</span>
            <span class="chip peach">подсветка</span>
            <span class="place p1">1 место</span><span class="place p3">3 место</span>
            ${c.theme?.brand || c.theme?.cta ? '<button class="btn s ghost" data-action="theme-reset">Вернуть цвета темы</button>' : ''}
          </div>
        </section>
      </div><aside class="side">
        <section class="card stack" style="gap:16px">
          <h3>Логотип</h3>
          <div class="row" style="gap:16px">
            ${c.logo ? `<img class="logo-preview" src="${c.logo}" alt="Логотип чемпионата">` : `<span class="logo-fallback">${esc(c.short || 'LB')}</span>`}
            <div class="col" style="gap:8px">
              <label class="btn s primary file-btn">${I.plus}<span>${c.logo ? 'Заменить' : 'Загрузить'}</span><input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" data-change="champ-logo"></label>
              ${c.logo ? '<button class="btn s ghost" data-action="champ-logo-remove">Убрать</button>' : ''}
            </div>
          </div>
          <p class="xs muted">PNG, JPG, SVG или WebP, лучше квадратный. Картинка уменьшается до 256 px и хранится в этом браузере.</p>
        </section>
      </aside></div>`;
  const body = `
    <div class="page-head"><div class="col" style="gap:8px"><h1>Чемпионат</h1><p class="muted">Название, сроки и оформление на отдельных вкладках.</p></div></div>
    <div class="tabs">${tabs.map(([id, label]) => `<button class="tab ${tab === id ? 'active' : ''}" data-action="settings-tab" data-tab="${id}">${label}</button>`).join('')}</div>
    ${content}`;
  return shell('org/settings', body);
}

// ---------- Номинации ----------
export function nominations() {
  const s = st();
  const body = `
    <div class="page-head">
      <div class="col" style="gap:8px"><h1>Номинации</h1><p class="muted">Критерии, максимумы баллов, судьи и ракурсы фото настраиваются отдельно для каждой номинации.</p></div>
      <button class="btn primary" data-action="nom-new">${I.plus}<span>Добавить номинацию</span></button>
    </div>
    ${ui.setupNomForm ? `<form class="card stack" data-form="setup-nom" style="border:2px solid var(--brand)">
      <div class="row-between"><h3>Новая номинация</h3><button type="button" class="btn xs ghost" data-action="setup-nom-cancel">Отмена</button></div>
      <div class="grid-3">
        <div class="field req"><label for="sn-name">Название</label><input id="sn-name" name="name" class="input" required placeholder="Брови пудровое"></div>
        <div class="field req"><label for="sn-block">Блок</label><select id="sn-block" name="block" class="input">${s.blocks.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div>
        <div class="field req"><label for="sn-prefix">Номера работ</label><input id="sn-prefix" name="prefix" class="input" required placeholder="БП-1xx"></div>
      </div>
      <div class="field req"><label for="sn-tpl">Критерии</label><select id="sn-tpl" name="template" class="input">${Object.entries(TEMPLATE_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="row"><button class="btn primary" type="submit">Добавить</button></div>
    </form>` : ''}
    ${s.blocks.map((b) => `
      <section class="stack">
        <h3>${esc(b.name)}</h3>
        <div class="grid-4">
          ${s.nominations.filter((n) => n.block === b.id).map((n) => {
            const p = progress(n.id);
            return `<a class="card stack" style="gap:10px;color:var(--ink)" href="${href('org', 'nomination', n.id)}">
              <div class="row-between"><b style="font-size:17px">${esc(n.name)}</b><span class="chip">${esc(n.prefix)}</span></div>
              <span class="small muted">${worksOfNom(n.id).length} ${plural(worksOfNom(n.id).length, 'работа', 'работы', 'работ')} · ${n.judgeIds.length} ${plural(n.judgeIds.length, 'судья', 'судьи', 'судей')} · ${n.criteria.length} ${plural(n.criteria.length, 'критерий', 'критерия', 'критериев')} · макс ${maxOf(n)}</span>
              ${bar(p.frac, p.frac >= 1 ? 'ok' : 'warn')}
              ${n.confirmed ? '<span class="chip ok" style="align-self:flex-start">форма из прошлого чемпионата</span>' : '<span class="chip peach" style="align-self:flex-start">шаблон · ждём форму эксперта</span>'}
            </a>`;
          }).join('')}
        </div>
      </section>`).join('')}`;
  return shell('org/nominations', body);
}

export function nomination(id) {
  const s = st();
  const n = nomById(id);
  if (!n) return shell('org/nominations', '<div class="empty">Номинация не найдена.</div>');
  const tab = ui.orgNomTab;
  const works = worksOfNom(id);
  const max = maxOf(n);

  const worksTab = `
    <section class="card flat">
      ${tableToolbar('works', 'Номер работы, участник, страна', [['', 'Все'], ['cat-junior', 'Юниоры'], ['cat-master', 'Мастера'], ['cat-expert', 'Эксперты'], ['placed', 'С местом'], ['noplace', 'Без места'], ['pending', 'Не все судьи']])}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Работа</th><th>Участник</th><th>Категория</th><th>Судьи</th><th>Средний балл</th><th>Место</th></tr></thead>
        <tbody data-rows="works">${works.map((w) => {
          const r = result(w);
          const pl = placeOf(w);
          const p = partById(w.pid);
          return `<tr data-search="${esc((w.code + ' ' + p.name + ' ' + p.insta + ' ' + p.country).toLowerCase())}" data-tags="cat-${w.cat} ${pl.place >= 1 ? 'placed' : 'noplace'} ${r.sent < r.of ? 'pending' : 'judged'}">
            <td class="work"><a style="color:var(--ink)" href="${href('org', 'work', w.code)}">${esc(w.code)}</a></td>
            <td><b>${esc(p.name)}</b><div class="xs muted">${esc(p.insta)} · ${esc(p.country)}</div></td>
            <td><span class="chip">${catName(w.cat)}</span></td>
            <td class="num">${r.sent} из ${r.of}</td>
            <td class="pct num">${pct(r.pct)}</td>
            <td>${placeChip(pl.place, pl.manual)}</td></tr>`;
        }).join('')}</tbody>
      </table></div><div class="table-empty hide" data-empty="works">Ничего не найдено.</div>
    </section>`;

  const groupsList = [...new Set(n.criteria.map((c) => c.group))];
  const critRows = n.criteria.map((c, i) => `
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) minmax(0,2fr) 90px 92px 92px 40px;gap:10px;align-items:center;padding:10px 12px;border-radius:14px;background:var(--fill)">
      <input class="input s" style="background:#fff" value="${esc(c.group)}" list="groups-${esc(id)}" data-change="crit-field" data-nom="${esc(id)}" data-i="${i}" data-field="group" aria-label="Группа">
      <input class="input s b" style="background:#fff" value="${esc(c.name)}" data-change="crit-field" data-nom="${esc(id)}" data-i="${i}" data-field="name" aria-label="Название критерия">
      <input class="input s" style="background:#fff" value="${esc(c.hint)}" data-change="crit-field" data-nom="${esc(id)}" data-i="${i}" data-field="hint" aria-label="Подсказка судье">
      <input class="input s num" style="background:#fff;width:100%" inputmode="decimal" value="${num(c.max)}" data-change="crit-field" data-nom="${esc(id)}" data-i="${i}" data-field="max" aria-label="Максимум баллов">
      <label class="check xs" title="По критериям техники разводят работы с одинаковым процентом"><input type="checkbox" ${c.tech ? 'checked' : ''} data-change="crit-tech" data-nom="${esc(id)}" data-i="${i}">техника</label>
      <label class="check xs" title="Судья может ставить половинки: 3,5"><input type="checkbox" ${c.half ? 'checked' : ''} data-change="crit-half" data-nom="${esc(id)}" data-i="${i}">дробные</label>
      <button class="btn icon ghost" data-action="del-crit" data-nom="${esc(id)}" data-i="${i}" aria-label="Удалить критерий">${I.trash}</button>
    </div>`).join('');

  const offline = s.championship.format === 'offline';
  const judgesOfNom = n.judgeIds.map((jid) => judgeById(jid)).filter(Boolean);
  const splitCard = offline ? `
        <section class="card stack">
          <div class="row-between"><h3>Кто оценивает критерии</h3><span class="chip">офлайн</span></div>
          <p class="small muted">Часть критериев оценивают все судьи, остальные распределяют на брифинге. Процент считается по каждому критерию из оценок тех, кто его судил.</p>
          <div class="table-wrap"><table class="table compact">
            <thead><tr><th>Критерий</th>${judgesOfNom.map((j) => `<th style="text-transform:none;letter-spacing:0">${esc(j.short)}</th>`).join('')}</tr></thead>
            <tbody>${n.criteria.map((c) => { const who = judgesOfCrit(n, c.id); return `<tr><td class="small">${esc(c.name)}${who.length === n.judgeIds.length ? ' <span class="xs muted">· все</span>' : ''}</td>${judgesOfNom.map((j) => `<td><input type="checkbox" ${who.includes(j.id) ? 'checked' : ''} data-change="crit-judge" data-nom="${esc(id)}" data-crit="${esc(c.id)}" data-judge="${j.id}" aria-label="${esc(j.short)} оценивает «${esc(c.name)}»"></td>`).join('')}</tr>`; }).join('')}</tbody>
          </table></div>
          ${isSplit(n) ? '' : '<span class="xs muted">Сейчас все судьи оценивают все критерии.</span>'}
        </section>` : '';
  const setupTab = `
    <div class="two-col">
      <div class="main stack">
        <section class="card stack">
          <div class="grid-3">
            <div class="field"><label for="n-name">Название</label><input id="n-name" class="input" value="${esc(n.name)}" data-change="nom-field" data-nom="${esc(id)}" data-field="name"></div>
            <div class="field"><label for="n-prefix">Номера работ</label><input id="n-prefix" class="input" value="${esc(n.prefix)}" data-change="nom-field" data-nom="${esc(id)}" data-field="prefix"></div>
            <div class="field"><label for="n-block">Блок</label><select id="n-block" class="input" data-change="nom-field" data-nom="${esc(id)}" data-field="block">${s.blocks.map((b) => `<option value="${b.id}" ${b.id === n.block ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
          </div>
        </section>
        <section class="card stack">
          <div class="row-between"><h3>Критерии оценки</h3><span class="small muted">Группа · критерий · подсказка судье · максимум · техника · дробные баллы</span></div>
          <datalist id="groups-${esc(id)}">${groupsList.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
          ${critRows}
          <button class="btn s" style="align-self:flex-start;border:1px dashed var(--line-2);background:transparent" data-action="add-crit" data-nom="${esc(id)}">${I.plus}<span>Добавить критерий</span></button>
          <div style="display:grid;grid-template-columns:minmax(0,1fr) 90px;gap:10px;align-items:center;padding:10px 12px;border-radius:14px;background:var(--danger-bg)">
            <div><b class="small">Штрафные баллы, до</b><div class="xs muted">${esc(n.penaltyHint)}</div></div>
            <input class="input s num" style="background:#fff;width:100%" value="${n.penaltyMax}" data-change="nom-field" data-nom="${esc(id)}" data-field="penaltyMax" aria-label="Максимальный штраф">
          </div>
          <div class="row-between" style="padding:16px 18px;border-radius:14px;background:${max === 100 ? 'var(--ok-bg)' : 'var(--info-bg)'}">
            <div class="col" style="gap:2px">
              <b style="color:${max === 100 ? 'var(--ok)' : 'var(--info)'}">Максимум на судью: ${num(max)} ${plural(max, 'балл', 'балла', 'баллов')}</b>
              <span class="small">${isSplit(n) ? `Процент работы = сумма средних по каждому критерию ÷ ${num(max)}` : `Процент работы = сумма баллов всех судей ÷ (число судей × ${num(max)})`}. Штраф не уводит итог судьи ниже нуля.</span>
            </div>
            ${max === 100 ? '' : '<span class="small">Можно и не 100, процент всё равно считается верно</span>'}
          </div>
        </section>
        ${splitCard}
      </div>
      <aside class="side">
        <section class="card stack" style="gap:12px">
          <h3>Судьи номинации</h3>
          <p class="small muted">${offline ? 'Каждый отмеченный судья обязан оценить свои критерии во всех работах номинации.' : 'Каждый отмеченный судья оценивает все работы номинации целиком. Если не закончил, снимите отметку, и его оценки не войдут в подсчёт.'} Если судья связан с участником, не назначайте его на эту номинацию.</p>
          <div class="col" style="gap:8px">
            ${s.judges.map((j) => `<label class="check small"><input type="checkbox" ${n.judgeIds.includes(j.id) ? 'checked' : ''} data-change="nom-judge" data-nom="${esc(id)}" data-judge="${j.id}">${esc(j.name)}</label>`).join('')}
          </div>
        </section>
        <section class="card stack" style="gap:12px">
          <h3>Что сдаёт участник</h3>
          <div class="field"><label for="n-photos">Ракурсы фото через запятую</label><textarea id="n-photos" class="input" style="min-height:90px" data-change="nom-field" data-nom="${esc(id)}" data-field="photos">${esc(n.photos.join(', '))}</textarea></div>
          <div class="field"><label for="n-videos">Видео через запятую</label><textarea id="n-videos" class="input" style="min-height:60px" data-change="nom-field" data-nom="${esc(id)}" data-field="videos" placeholder="Пусто, если видео не нужно">${esc((n.videos || []).join(', '))}</textarea></div>
          <p class="xs muted">Судья видит эти списки как чек-лист. Нет ракурса, значит 0 по критерию.</p>
        </section>
      </aside>
    </div>`;

  const body = `
    <div class="crumbs"><a href="#/org/nominations">Номинации</a><span>›</span><span>${esc(blockName(n.block))}</span></div>
    <div class="page-head">
      <div class="col" style="gap:8px"><h1>${esc(n.name)}</h1><span class="small muted">${works.length} ${plural(works.length, 'работа', 'работы', 'работ')} · ${n.judgeIds.length} ${plural(n.judgeIds.length, 'судья', 'судьи', 'судей')} · максимум ${num(max)} на судью</span></div>
      ${n.confirmed ? '<span class="chip ok">форма из прошлого чемпионата</span>' : '<span class="chip peach">шаблон · ждём форму эксперта</span>'}
    </div>
    <div class="tabs">
      <button class="tab ${tab === 'works' ? 'active' : ''}" data-action="org-nom-tab" data-tab="works">Работы <span class="count">${works.length}</span></button>
      <button class="tab ${tab === 'setup' ? 'active' : ''}" data-action="org-nom-tab" data-tab="setup">Критерии и судьи</button>
    </div>
    ${tab === 'works' ? worksTab : setupTab}`;
  return shell('org/nominations', body);
}

// ---------- Судьи ----------
// Форма судьи: одна и та же для нового и для правки. Фото, регалии и описание показываются на странице чемпионата.
function judgeForm(j) {
  const s = st();
  const v = (k) => esc(j?.[k] || '');
  return `
    <form class="card stack" data-form="org-judge" style="border:2px solid var(--brand)">
      <div class="row-between"><h3>${j ? 'Судья' : 'Новый судья'}</h3><button class="btn xs ghost" type="button" data-action="judge-cancel">Отмена</button></div>
      <div class="row" style="gap:20px;align-items:flex-start;flex-wrap:nowrap">
        <div class="col" style="gap:8px;align-items:center;flex:none">
          <span id="nj-photo-box">${j?.photo ? `<img class="ev-face lg" src="${j.photo}" alt="">` : `<span class="ev-face lg">${esc(j?.initials || '')}</span>`}</span>
          <label class="btn xs file-btn">${I.photo}<span>Фото</span><input type="file" accept="image/png,image/jpeg,image/webp" data-change="judge-photo"></label>
          <button class="btn xs ghost" type="button" data-action="judge-photo-remove">Убрать</button>
          <input type="hidden" name="photo" id="nj-photo" value="${j?.photo || ''}">
        </div>
        <div class="stack" style="gap:12px;flex:1;min-width:0">
          <div class="grid-3">
            <div class="field req"><label for="nj-name">Имя и фамилия</label><input id="nj-name" name="name" class="input" required value="${v('name')}"></div>
            <div class="field req"><label for="nj-email">Почта</label><input id="nj-email" name="email" class="input" type="email" required placeholder="для входа в ведомости" value="${v('email')}"></div>
            <div class="field"><label for="nj-country">Страна <span class="opt">необязательно</span></label><input id="nj-country" name="country" class="input" value="${v('country')}"></div>
          </div>
          <div class="field"><label for="nj-title">Регалии одной строкой <span class="opt">необязательно</span></label><input id="nj-title" name="title" class="input" maxlength="80" placeholder="Тренер, призёр чемпионатов, 10 лет в профессии" value="${v('title')}"></div>
          <div class="field"><label for="nj-bio">О судье <span class="opt">необязательно</span></label><textarea id="nj-bio" name="bio" class="input" style="min-height:90px" placeholder="Опыт, школа, достижения: два-три предложения">${v('bio')}</textarea><span class="xs muted">Фото, регалии и описание видят гости на странице чемпионата. Почту не видит никто, кроме вас.</span></div>
        </div>
      </div>
      <div class="field req"><span class="label">Номинации, которые судит</span>
        ${s.blocks.map((b) => `<div class="row" style="gap:10px;padding:6px 0"><b class="small muted" style="width:150px">${esc(b.name)}</b>${s.nominations.filter((n) => n.block === b.id).map((n) => `<label class="check small"><input type="checkbox" name="nom" value="${n.id}" ${j && n.judgeIds.includes(j.id) ? 'checked' : ''}>${esc(n.name)}</label>`).join('')}</div>`).join('')}
        <span class="xs muted">Судья получит ссылку для входа и увидит только работы отмеченных номинаций, без имён участников.</span>
      </div>
      <div class="row"><button class="btn primary" type="submit">${j ? 'Сохранить' : 'Создать судью'}</button></div>
    </form>`;
}

// Фото судьи: квадрат 400 px по центру кадра.
function fitFace(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error('Нужна картинка JPG, PNG или WebP')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 400;
      const cv = document.createElement('canvas');
      cv.width = S; cv.height = S;
      const k = Math.max(S / img.width, S / img.height);
      cv.getContext('2d').drawImage(img, (S - img.width * k) / 2, (S - img.height * k) / 2, img.width * k, img.height * k);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Это не картинка')); };
    img.src = url;
  });
}

export function judges() {
  const s = st();
  const rows = s.judges.map((j) => {
    const x = judgeStats(j.id);
    const noms = s.nominations.filter((n) => n.judgeIds.includes(j.id));
    const total = x.assigned - x.recused;
    return `<tr data-search="${esc((j.name + ' ' + j.country + ' ' + noms.map((n) => n.name).join(' ')).toLowerCase())}" data-tags="${x.left ? 'todo' : 'done'} ${j.invite && !j.invite.confirmed ? 'unconfirmed' : 'confirmed'} ${noms.map((n) => 'block-' + n.block).join(' ')}">
      <td><div class="row" style="gap:10px;flex-wrap:nowrap">${judgeFace(j)}<div><b>${esc(j.name)}</b><div class="xs muted">${esc(j.country)}</div>${j.title ? `<div class="xs muted" data-no-i18n>${esc(j.title)}</div>` : ''}${j.photo && j.bio ? '' : `<div class="xs" style="color:var(--warn)">${j.photo ? 'нет описания' : j.bio ? 'нет фото' : 'нет фото и описания'}</div>`}</div></div></td>
      <td class="small">${noms.map((n) => esc(n.name)).join(', ') || '–'}</td>
      <td>${inviteChip('judge', j)}</td>
      <td class="num">${x.sent} из ${total}${x.draft ? ` <span class="xs" style="color:var(--warn)">· ${x.draft} в черновике</span>` : ''}${x.recused ? ` <span class="xs muted">· ${x.recused} отвод</span>` : ''}</td>
      <td style="min-width:120px">${bar(total ? x.sent / total : 0, x.left ? 'warn' : 'ok')}</td>
      <td><div class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn xs" data-action="judge-edit" data-id="${j.id}">Изменить</button>${x.left ? `<button class="btn xs" data-action="remind" data-who="${esc(j.short)}">Напомнить</button>` : '<span class="chip ok">готово</span>'}<button class="btn xs ghost" data-action="impersonate" data-role="judge" data-id="${j.id}">Войти как</button></div></td>
    </tr>`;
  }).join('');
  const body = `
    <div class="page-head">
      <div class="col" style="gap:8px"><h1>Судьи</h1><p class="muted">Кто сколько оценил. «Войти как» открывает кабинет судьи, вернуться можно кнопкой в шапке.</p></div>
      <div class="row"><button class="btn" data-action="remind" data-who="all">${I.bell}<span>Напомнить всем, кто не закончил</span></button><button class="btn primary" data-action="judge-new">${I.plus}<span>Добавить судью</span></button></div>
    </div>
    ${(s.judgeApps || []).length ? `
    <section class="card stack" style="gap:12px">
      <div class="row-between"><h3>Заявки судей <span class="chip peach">${s.judgeApps.length}</span></h3><span class="small muted">со страницы чемпионата</span></div>
      ${s.judgeApps.map((a) => `<div class="row-between" style="gap:16px;padding-top:12px;border-top:1px solid var(--line);align-items:flex-start">
        <div class="col" style="gap:2px;flex:1;min-width:220px"><b>${esc(a.name)}</b><span class="xs muted">${esc(a.email)}${a.country ? ' · ' + esc(a.country) : ''} · ${dateTime(a.at)}</span><span class="small" data-no-i18n>${esc(a.about)}</span></div>
        <div class="row" style="gap:6px"><button class="btn s primary" data-action="japp-accept" data-id="${a.id}">Пригласить в жюри</button><button class="btn s ghost" data-action="japp-decline" data-id="${a.id}">Отклонить</button></div>
      </div>`).join('')}
    </section>` : ''}
    ${ui.newJudge || ui.editJudge ? judgeForm(judgeById(ui.editJudge)) : ''}
    <section class="card flat">
      ${tableToolbar('judges', 'Имя, страна, номинация', [['', 'Все'], ['todo', 'Не закончили'], ['done', 'Готово'], ['unconfirmed', 'Не подтвердили'], ['block-lash', 'Ресницы'], ['block-lami', 'Лами'], ['block-brows', 'Брови']])}
      <div class="table-wrap"><table class="table">
      <thead><tr><th>Судья</th><th>Номинации</th><th>Приглашение</th><th>Отправлено</th><th>Прогресс</th><th></th></tr></thead>
      <tbody data-rows="judges">${rows}</tbody>
    </table></div><div class="table-empty hide" data-empty="judges">Ничего не найдено.</div></section>`;
  return shell('org/judges', body);
}

// ---------- Участники ----------
export function participants() {
  const s = st();
  const rows = s.participants.map((p) => {
    const works = s.works.filter((w) => w.pid === p.id);
    const cats = [...new Set(works.map((w) => w.cat))];
    const payTag = p.free ? 'free' : p.paid ? 'paid' : 'unpaid';
    return `<tr data-search="${esc((p.name + ' ' + p.insta + ' ' + p.country + ' ' + works.map((w) => w.code).join(' ')).toLowerCase())}" data-tags="${cats.map((c) => 'cat-' + c).join(' ')} ${p.cat ? 'cat-' + p.cat : ''} ${payTag} ${p.invite && !p.invite.confirmed ? 'unconfirmed' : 'confirmed'}">
      <td><b>${esc(p.name)}</b><div class="xs muted">${esc(p.insta)}</div></td>
      <td class="small">${esc(p.country)}</td>
      <td class="small">${works.map((w) => `<a href="${href('org', 'work', w.code)}">${esc(w.code)}</a>${(w.status || 'submitted') === 'draft' ? ' <span class="xs muted">черновик</span>' : ''}`).join(', ') || '<span class="muted">–</span>'}</td>
      <td>${cats.map((c) => `<span class="chip">${catName(c)}</span>`).join(' ') || (p.cat ? `<span class="chip">${catName(p.cat)}</span>` : '')}</td>
      <td>${p.free ? '<span class="chip peach">бесплатно</span>' : p.paid ? '<span class="chip ok">оплачено</span>' : `<button class="btn xs" data-action="mark-paid" data-id="${p.id}">Отметить оплату</button>`}</td>
      <td>${inviteChip('part', p)}</td>
      <td class="small">${(() => { const g = grandPrixAll().filter((x) => x.rows.some((r) => r.p.id === p.id)).map((x) => ({ gp: '<b>Гран-при</b> ', vice: '<b>Вице-Гран-при</b> ' }[x.rows.find((r) => r.p.id === p.id).title] || '') + esc(x.block.name.toLowerCase())); return g.length ? g.join('<br>') : '<span class="muted">–</span>'; })()}</td>
      <td><button class="btn xs ghost" data-action="impersonate" data-role="part" data-id="${p.id}">Войти как</button></td>
    </tr>`;
  }).join('');
  const body = `
    <div class="page-head">
      <div class="col" style="gap:8px"><h1>Участники</h1><p class="muted">Имена, инстаграм и страна видит только организатор. Судьи и публика видят номера работ.</p></div>
      <div class="row"><button class="btn" data-action="demo-only">Импорт из Excel</button>${s.championship.format === 'offline' ? `<button class="btn" data-action="hall-new">${I.plus}<span>Зарегистрировать работу в зале</span></button>` : ''}<button class="btn primary" data-action="part-new">${I.plus}<span>Добавить участника</span></button></div>
    </div>
    ${ui.hallWork ? `
    <form class="card stack" data-form="hall-work" style="border:2px solid var(--brand)">
      <div class="row-between"><div class="col" style="gap:4px"><h3>Работа в зале</h3><span class="small muted">Участник пришёл с моделью: выберите его и номинацию, и система выдаст номер работы. Фото не нужны, судьи оценивают на месте.</span></div><button class="btn xs ghost" type="button" data-action="hall-cancel">Отмена</button></div>
      <div class="grid-3">
        <div class="field req"><label for="hw-part">Участник</label><select id="hw-part" name="pid" class="input" required>${s.participants.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div>
        <div class="field req"><label for="hw-nom">Номинация</label><select id="hw-nom" name="nomId" class="input" required>${s.nominations.map((n) => `<option value="${n.id}">${esc(n.name)}</option>`).join('')}</select></div>
        <div class="field req"><label for="hw-cat">Категория</label><select id="hw-cat" name="cat" class="input">${CATEGORIES.map((x) => `<option value="${x.id}">${x.name}</option>`).join('')}</select></div>
      </div>
      <div class="row"><button class="btn primary" type="submit">Выдать номер</button></div>
    </form>` : ''}
    ${ui.newParticipant ? `
    <form class="card stack" data-form="org-participant" style="border:2px solid var(--brand)">
      <div class="row-between"><h3>Новый участник</h3><button class="btn xs ghost" type="button" data-action="part-cancel">Отмена</button></div>
      <div class="grid-3">
        <div class="field req"><label for="np-name">Имя и фамилия</label><input id="np-name" name="name" class="input" required></div>
        <div class="field req"><label for="np-email">Почта</label><input id="np-email" name="email" class="input" type="email" required placeholder="для входа и дипломов"></div>
        <div class="field req"><label for="np-country">Страна</label><input id="np-country" name="country" class="input" required></div>
        <div class="field"><label for="np-insta">Инстаграм <span class="opt">необязательно</span></label><input id="np-insta" name="insta" class="input" placeholder="@ник"></div>
        <div class="field req"><label for="np-cat">Категория</label><select id="np-cat" name="cat" class="input">${CATEGORIES.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
        <div class="field"><label for="np-paid">Оплата</label><select id="np-paid" name="paid" class="input"><option value="">Ожидает оплаты</option><option value="paid">Оплачено</option><option value="free">Бесплатное участие</option></select></div>
      </div>
      <p class="xs muted">Звёздочкой отмечены обязательные поля. Участник получит письмо со ссылкой для входа и сможет подать работы и править профиль.</p>
      <div class="row"><button class="btn primary" type="submit">Создать участника</button></div>
    </form>` : ''}
    <section class="card flat">
      ${tableToolbar('participants', 'Имя, инстаграм, страна, номер работы', [['', 'Все'], ['cat-junior', 'Юниоры'], ['cat-master', 'Мастера'], ['cat-expert', 'Эксперты'], ['unpaid', 'Не оплатили'], ['unconfirmed', 'Не подтвердили']])}
      <div class="table-wrap"><table class="table">
      <thead><tr><th>Участник</th><th>Страна</th><th>Работы</th><th>Категория</th><th>Оплата</th><th>Приглашение</th><th>Гран-при</th><th></th></tr></thead>
      <tbody data-rows="participants">${rows}</tbody>
    </table></div><div class="table-empty hide" data-empty="participants">Ничего не найдено.</div></section>`;
  return shell('org/participants', body);
}

// ---------- Работа: все ведомости, правка оценок ----------
export function work(code) {
  const s = st();
  const w = workByCode(code);
  if (!w) return shell('org', '<div class="empty">Работа не найдена.</div>');
  const n = nomOf(w);
  const p = partById(w.pid);
  const r = result(w);
  const pl = placeOf(w);
  const sheets = s.sheets[code] || {};
  const cols = n.judgeIds.map((jid) => ({ j: judgeById(jid), sh: sheets[jid] || null }));
  const audit = s.audit.filter((a) => a.code === code);
  const appealOpen = (s.appeals || []).some((a) => a.code === code && a.status === 'open');
  // После публикации оценки закрыты. Исключение — открытая апелляция: её разбирают уже после оглашения.
  const locked = s.championship.stage === 'published' && !appealOpen;

  const cell = (jid, sh, critId, val, max) => (critId !== 'pen' && !judgesOfCrit(n, critId).includes(jid)
    ? '<span class="muted" title="Этот критерий оценивают другие судьи">·</span>'
    : sh && sh.status !== 'recused'
    ? `<input class="input s num" style="width:64px;height:36px;font-size:15px" inputmode="decimal" value="${val == null ? '' : num(val)}" data-change="org-score" data-code="${esc(code)}" data-judge="${jid}" data-crit="${esc(critId)}" aria-label="Оценка" ${locked ? 'disabled' : ''}>`
    : '<span class="muted">–</span>');

  const groupRows = groupsOf(n).map((g) => `
    <tr><td colspan="${cols.length + 2}" style="background:var(--bg);padding:8px 24px"><span class="group-title">${esc(g.name)}</span></td></tr>
    ${g.items.map((c) => `<tr><td><b class="small">${esc(c.name)}</b></td><td class="small muted num">${num(c.max)}</td>${cols.map(({ j, sh }) => `<td>${cell(j.id, sh, c.id, sh?.v[c.id], c.max)}</td>`).join('')}</tr>`).join('')}`).join('');

  const statusChip = (sh) => {
    if (!sh) return '<span class="chip">не начал</span>';
    if (sh.status === 'sent') return '<span class="chip ok">отправил</span>';
    if (sh.status === 'recused') return '<span class="chip">отвод</span>';
    return '<span class="chip warn">черновик</span>';
  };

  const body = `
    <div class="crumbs"><a href="#/org/nominations">Номинации</a><span>›</span><a href="${href('org', 'nomination', n.id)}">${esc(n.name)}</a><span>›</span><span>${esc(code)}</span></div>
    <div class="page-head">
      <div class="col" style="gap:8px">
        <h1>Работа ${esc(code)}</h1>
        <div class="row small"><span class="chip">${esc(n.name)}</span>${s.championship.stage === 'published' ? `<span class="chip">${catName(w.cat)}</span>` : `<select class="input s" style="width:auto;height:32px" data-change="work-cat" data-code="${esc(code)}" aria-label="Категория работы" title="Категорию проверяет организатор">${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === w.cat ? 'selected' : ''}>${c.name}</option>`).join('')}</select>`}<b>${esc(p.name)}</b><span class="muted">${esc(p.insta)} · ${esc(p.country)}</span></div>
      </div>
    </div>
    <div class="grid-4">
      <section class="card kpi"><span class="label">Средний балл</span><span class="value">${pct(r.pct)}</span><span class="small muted">${r.sent} из ${r.of} ${plural(r.of, 'судьи', 'судей', 'судей')} отправили</span></section>
      <section class="card kpi"><span class="label">Место</span><div class="mt-8">${placeChip(pl.place, pl.manual)}</div></section>
      <section class="card kpi"><span class="label">Разброс оценок</span><span class="value" style="color:${r.spread > 0.25 ? 'var(--danger)' : 'var(--ink)'}">${r.sent >= 2 ? `${num(Math.min(...r.totals))}–${num(Math.max(...r.totals))}` : '–'}</span><span class="small muted">из ${num(r.max)} баллов</span></section>
      <section class="card stack" style="gap:8px">
        <label class="label" for="override">Назначить место вручную</label>
        <select id="override" class="input s" data-change="override" data-code="${esc(code)}">
          <option value="" ${!pl.manual ? 'selected' : ''}>Автоматически по правилу</option>
          ${[1, 2, 3].map((x) => `<option value="${x}" ${pl.manual && pl.place === x ? 'selected' : ''}>${x} место</option>`).join('')}
          <option value="0" ${pl.manual && pl.place === 0 ? 'selected' : ''}>Без места</option>
        </select>
        <span class="xs muted">В таблице будет пометка «решение оргкомитета»</span>
      </section>
    </div>
    ${(() => {
      const reqs = (s.editRequests || []).filter((r) => r.code === code && r.status === 'open');
      const aps = appealsOf(code);
      if (!reqs.length && !aps.length) return '';
      return `<section class="card stack" style="gap:10px;border:2px solid var(--warn)">
        ${reqs.map((r) => `<div class="attention"><b><span data-no-i18n>${esc(judgeById(r.judgeId)?.short || '')}</span> просит изменить отправленную оценку</b><span class="small muted">${dateTime(r.at)} · обсудите правку с судьёй</span>
          <div class="row"><button class="btn xs primary" data-action="er-open" data-id="${r.id}">Открыть ведомость судье</button><button class="btn xs" data-action="er-close" data-id="${r.id}">Поправлю сам в таблице ниже</button></div></div>`).join('')}
        ${aps.map((a) => `<div class="attention"><b>Апелляция участника${a.status === 'open' ? '' : a.status === 'changed' ? ' · оценку пересмотрели' : ' · оставили без изменений'}</b><span class="small" data-no-i18n>${esc(a.text)}</span><span class="xs muted">${dateTime(a.at)}${a.reply ? ` · ответ: <span data-no-i18n>${esc(a.reply)}</span>` : ''}</span>
          ${a.status === 'open' ? `<textarea id="ap-reply-${a.id}" class="input" rows="2" placeholder="Ответ участнику (необязательно)"></textarea><div class="row"><button class="btn xs primary" data-action="ap-resolve" data-id="${a.id}" data-v="changed">Оценку пересмотрели</button><button class="btn xs" data-action="ap-resolve" data-id="${a.id}" data-v="kept">Оставить без изменений</button></div>` : ''}</div>`).join('')}
      </section>`;
    })()}
    <section class="card flat">
      <div class="section-title"><h3>Ведомости судей</h3><span class="small muted">${locked ? 'Итоги опубликованы, правка закрыта' : s.championship.stage === 'published' ? 'Идёт апелляция: оценку можно исправить, правка останется в истории, места пересчитаются' : `Организатор может исправить любую оценку. ${{ none: 'Уведомлений нет, правка останется в истории.', participant: 'Участник увидит отметку об изменении.', judge: 'Судья увидит отметку об изменении.' }[editNoticeTo()]}`}</span></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Критерий</th><th>Макс</th>${cols.map(({ j }) => `<th style="text-transform:none;letter-spacing:0">${esc(j.short)}</th>`).join('')}</tr></thead>
        <tbody>
          ${groupRows}
          <tr><td><b class="small" style="color:var(--danger)">Штраф</b></td><td class="small muted">−${n.penaltyMax}</td>${cols.map(({ j, sh }) => `<td>${cell(j.id, sh, 'pen', sh?.pen ?? 0)}</td>`).join('')}</tr>
          <tr><td><b>Итого</b></td><td class="small muted num">${num(r.max)}</td>${cols.map(({ j, sh }) => `<td class="b num">${sh && sh.status !== 'recused' ? num(sheetTotal(sh, n, j.id)) : '–'}</td>`).join('')}</tr>
          <tr><td class="small muted">Статус</td><td></td>${cols.map(({ j, sh }) => `<td>${statusChip(sh)}${sh && sh.status === 'draft' ? `<div class="xs muted">${filledCount(sh, n, j.id)} из ${critsOf(n, j.id).length}</div>` : ''}</td>`).join('')}</tr>
        </tbody>
      </table></div>
    </section>
    <div class="grid-2">
      <section class="card stack" style="gap:10px">
        <h3>Комментарии судей</h3>
        ${cols.filter(({ sh }) => sh && (sh.comment || '').trim()).map(({ j, sh }) => `<div class="col" style="gap:4px;padding:12px 14px;border-radius:14px;background:var(--fill)"><span class="xs b muted">${esc(j.name)} · участник видит «Судья ${n.judgeIds.indexOf(j.id) + 1}»</span><span class="small">${esc(sh.comment)}</span></div>`).join('') || '<p class="small muted">Пока нет комментариев.</p>'}
      </section>
      <section class="card stack" style="gap:10px">
        <h3>История изменений</h3>
        ${audit.length ? audit.slice().reverse().map((a) => `<div class="small" style="padding:8px 0;border-top:1px solid var(--line)"><b>${esc(judgeById(a.judgeId)?.short || '')}</b> · ${esc(a.critName)}: ${num(a.from)} → ${num(a.to)} <span class="muted">· ${dateTime(a.at)}</span></div>`).join('') : '<p class="small muted">Организатор оценки не менял.</p>'}
      </section>
    </div>`;
  return shell('org/nominations', body);
}

// ---------- Места, Гран-при, спец-призы ----------
export function places() {
  const s = st();
  const set = s.settings;
  const sum = placeSummary();
  const gp = grandPrixAll();
  const rule = (id, title, text) => `
    <button class="card stack" style="gap:6px;text-align:left;cursor:pointer;border:2px solid ${set.placeRule === id ? 'var(--brand)' : 'transparent'}" data-action="set-rule" data-rule="${id}" aria-pressed="${set.placeRule === id}">
      <div class="row-between"><b style="font-size:17px">${title}</b>${set.placeRule === id ? `<span class="chip peach">${I.check.replace('<svg', '<svg width="14" height="14"')}выбрано</span>` : ''}</div>
      <span class="small muted">${text}</span>
    </button>`;

  const thTable = `
    <div style="display:grid;grid-template-columns:minmax(0,1.2fr) repeat(3,minmax(0,1fr));gap:10px;align-items:center">
      <span></span><span class="label">1 место от</span><span class="label">2 место от</span><span class="label">3 место от</span>
      ${CATEGORIES.map((c) => `<b>${c.name}</b>${[0, 1, 2].map((i) => `<input class="input s num" style="width:100%" inputmode="decimal" value="${num(set.thresholds[c.id][i])}" data-change="th" data-cat="${c.id}" data-i="${i}" aria-label="${c.name}, ${i + 1} место, процент">`).join('')}`).join('')}
    </div>`;

  const prizeOpts = liveWorks().map((w) => `<option value="${esc(w.code)}" ${ui.prizeDraft.code === w.code ? 'selected' : ''}>${esc(w.code)} · ${esc(nomOf(w).name)}</option>`).join('');
  const judgeOpts = s.judges.map((j) => `<option value="${j.id}" ${ui.prizeDraft.judgeId === j.id ? 'selected' : ''}>${esc(j.name)}</option>`).join('');

  const body = `
    <div class="page-head">
      <div class="col" style="gap:8px"><h1>Места и Гран-при</h1><p class="muted">Правила задаются в настройках чемпионата: у каждого организатора свои. Всё пересчитывается сразу.</p></div>
      <a class="btn" href="#/org/ceremony">${I.trophy}<span>Экран церемонии</span></a>
      ${pubBtn()}
    </div>
    <div class="grid-3">
      ${rule('thresholds', 'Пороги по проценту', 'Место даётся, если средний балл не ниже порога своей категории. Место может остаться пустым. Так работают Perfection Champ и «Звёздный стиль».')}
      ${rule('ranking', 'Рейтинг в категории', 'Три лучших работы в каждой категории номинации получают 1, 2 и 3 место, если набрали минимальный процент.')}
      ${rule('manual', 'Вручную', 'Автоматически мест нет. Оргкомитет назначает их на странице каждой работы.')}
    </div>
    <div class="two-col">
      <div class="main stack">
        ${set.placeRule === 'thresholds' ? `<section class="card stack"><div class="row-between"><h3>Пороги по категориям, %</h3><span class="chip ok">по ответу эксперта</span></div>${thTable}
          <div class="col" style="gap:8px;padding-top:6px;border-top:1px solid var(--line)"><b class="small">Если на одно место претендуют несколько работ</b>
            <div class="tabs"><button class="tab s ${set.tieRule !== 'share' ? 'active' : ''}" data-action="set-tie" data-tie="shift">Распределять по баллам</button><button class="tab s ${set.tieRule === 'share' ? 'active' : ''}" data-action="set-tie" data-tie="share">Делить место</button></div>
            <span class="xs muted">По баллам: лучшая работа берёт место, следующие сдвигаются ниже.</span></div>
        </section>` : ''}
        ${set.placeRule !== 'manual' ? `<section class="card stack" style="gap:8px"><b class="small">Если у работ одинаковый процент</b>
          <div class="tabs"><button class="tab s ${set.tieBreak !== 'share' ? 'active' : ''}" data-action="set-tiebreak" data-v="technique">Выше тот, у кого больше за технику</button><button class="tab s ${set.tieBreak === 'share' ? 'active' : ''}" data-action="set-tiebreak" data-v="share">Делят место</button></div>
          <span class="xs muted">Критерии техники отмечаются в каждой номинации. Если и техника равна, место делят.</span></section>` : ''}
        ${set.placeRule === 'ranking' ? `<section class="card stack"><h3>Минимальный процент для места</h3><div class="row"><input class="input num" inputmode="decimal" value="${num(set.rankMin)}" data-change="setting" data-key="rankMin" aria-label="Минимальный процент"><span class="muted">%</span></div></section>` : ''}
        <section class="card stack">
          <h3>Что получится</h3>
          <div class="grid-4">
            <div class="kpi"><span class="label">1 место</span><span class="value">${sum[1]}</span></div>
            <div class="kpi"><span class="label">2 место</span><span class="value">${sum[2]}</span></div>
            <div class="kpi"><span class="label">3 место</span><span class="value">${sum[3]}</span></div>
            <div class="kpi"><span class="label">без места</span><span class="value">${sum[0]}</span></div>
          </div>
          ${sum.none ? `<p class="small muted">${sum.none} ${plural(sum.none, 'работа ещё не оценена', 'работы ещё не оценены', 'работ ещё не оценены')} ни одним судьёй.</p>` : ''}
        </section>
        <section class="card stack">
          <div class="row-between"><h3>Спец-призы судей</h3><span class="small muted">${s.prizes.length}</span></div>
          ${s.prizes.map((pz) => `<div class="row-between small" style="padding:10px 0;border-top:1px solid var(--line)"><span><b>${esc(pz.code)}</b> · ${esc(partById(workByCode(pz.code)?.pid)?.name || '')}</span><span class="row" style="gap:8px"><span class="muted">от ${esc(judgeById(pz.judgeId)?.short || 'организатора')}</span><button class="btn icon ghost" style="width:32px;height:32px" data-action="del-prize" data-id="${pz.id}" aria-label="Удалить спец-приз">${I.trash}</button></span></div>`).join('')}
          <div class="row" style="padding-top:8px;border-top:1px solid var(--line)">
            <select class="input s" style="flex:1 1 200px" data-change="prize-draft" data-field="code" aria-label="Работа"><option value="">Работа…</option>${prizeOpts}</select>
            <select class="input s" style="flex:1 1 200px" data-change="prize-draft" data-field="judgeId" aria-label="Кто дарит"><option value="">Кто дарит…</option>${judgeOpts}</select>
            <button class="btn s primary" data-action="add-prize">Добавить</button>
          </div>
        </section>
      </div>
      <aside class="side">
        ${gpBlocksCard(gp, { showAll: true })}
        <section class="card stack" style="gap:10px">
          <h3>Правила Гран-при</h3>
          <p class="small muted">Гран-при присуждается отдельно в каждом направлении. Считается сумма процентов призовых работ участника в направлении. Определяется, если претендентов не меньше заданного минимума.</p>
          <div class="field"><label for="gp-min">Минимум претендентов</label><input id="gp-min" class="input num" style="width:100%" value="${set.gpMin ?? 3}" data-change="setting" data-key="gpMin"></div>
          <div class="field"><label for="gp-vice">Вице-Гран-при</label><select id="gp-vice" class="input" data-change="rule" data-key="gpVice" data-num="1">${[[0, 'Нет'], [1, 'Одно'], [2, 'Два']].map(([v, t]) => `<option value="${v}" ${Number(set.gpVice || 0) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        </section>
        ${rulesCard(set)}
      </aside>
    </div>`;
  return shell('org/places', body);
}

// Правила судейства: правка отправленной оценки, кому сообщать о правке организатора, апелляции.
function rulesCard(set) {
  const offline = st().championship.format === 'offline';
  const opt = (key, v, t) => `<option value="${v}" ${(set[key] ?? '') === v ? 'selected' : ''}>${t}</option>`;
  return `
        <section class="card stack" style="gap:10px">
          <h3>Правила судейства</h3>
          <div class="field"><label for="r-edit">Судья хочет изменить отправленную оценку</label>
            <select id="r-edit" class="input" data-change="rule" data-key="judgeEdit">${opt('judgeEdit', 'ask', 'Просит организатора, правят вместе')}${opt('judgeEdit', 'self', 'Правит сам до конца судейства')}</select></div>
          <div class="field"><label for="r-notice">Кому сообщить, если организатор изменил оценку</label>
            <select id="r-notice" class="input" data-change="rule" data-key="editNotice">${opt('editNotice', 'auto', `По формату: ${offline ? 'сейчас участнику' : 'сейчас никому'}`)}${opt('editNotice', 'none', 'Никому')}${opt('editNotice', 'participant', 'Участнику')}${opt('editNotice', 'judge', 'Судье')}</select>
            <span class="xs muted">По формату: офлайн участнику, онлайн никому. История правок у организатора есть всегда.</span></div>
          <label class="check small"><input type="checkbox" ${set.appeals !== false ? 'checked' : ''} data-change="rule" data-key="appeals">Участник может оспорить оценку</label>
          ${set.appeals !== false ? `<div class="field"><label for="r-days">Онлайн: дней на апелляцию после оглашения</label><input id="r-days" class="input num" style="width:100%" value="${set.appealDays ?? 3}" data-change="setting" data-key="appealDays">
            <span class="xs muted">Офлайн апелляцию подают сразу, как только работу оценили, и до оглашения.</span></div>` : ''}
        </section>`;
}

// ---------- Действия ----------
function critName(n, critId) {
  if (critId === 'pen') return 'Штраф';
  return n.criteria.find((c) => c.id === critId)?.name || critId;
}

export const actions = {
  'org-nom-tab': (el) => { ui.orgNomTab = el.dataset.tab; rerender(); },
  'champ-format': (el) => {
    const c = st().championship;
    if ((c.format || 'online') === el.dataset.format) return;
    if (c.stage !== 'setup' && st().works.length && !confirmTwice('format:' + el.dataset.format, 'В чемпионате уже есть работы. Формат меняет подачу работ, правила и цену. Нажмите ещё раз, чтобы сменить')) return;
    c.format = el.dataset.format; save(); toast(el.dataset.format === 'offline' ? 'Формат: офлайн. Заполните площадку и расписание во вкладке «Сроки»' : 'Формат: онлайн'); rerender(); },
  'hall-new': () => { ui.newParticipant = false; ui.hallWork = true; rerender(); },
  'hall-cancel': () => { ui.hallWork = false; rerender(); },
  'part-new': () => { ui.bridge = null; ui.newParticipant = true; rerender(); },
  'nom-new': () => { ui.setupNomForm = true; rerender(); },
  'settings-tab': (el) => { ui.settingsTab = el.dataset.tab; rerender(); },
  'page-cover-remove': () => { const c = st().championship; savePage({ ...pageOf(c), cover: null, picture: 'trophy' }, 'Фото удалено'); },
  'page-picture': (el) => { const c = st().championship; savePage({ ...pageOf(c), picture: el.dataset.id }, 'Сохранено'); },
  'page-photo-remove': (el) => { const c = st().championship; const p = pageOf(c); savePage({ ...p, gallery: (p.gallery || []).filter((g) => g.id !== el.dataset.id) }, 'Фото убрано'); },
  'japp-accept': (el) => {
    const s = st();
    const a = (s.judgeApps || []).find((x) => x.id === el.dataset.id);
    if (!a) return;
    s.judgeApps = s.judgeApps.filter((x) => x.id !== a.id);
    addJudge({ name: a.name, email: a.email, country: a.country });
    toast('Судья добавлен, приглашение отправлено. Назначьте номинации');
    rerender();
  },
  'japp-decline': (el) => { const s = st(); s.judgeApps = (s.judgeApps || []).filter((x) => x.id !== el.dataset.id); save(); toast('Заявка отклонена'); rerender(); },
  'judge-edit': (el) => { ui.bridge = null; ui.newJudge = false; ui.editJudge = el.dataset.id; rerender(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  'judge-photo-remove': () => {
    document.getElementById('nj-photo').value = '';
    document.getElementById('nj-photo-box').innerHTML = '<span class="ev-face lg"></span>';
  },
  'judge-new': () => { ui.bridge = null; ui.editJudge = null; ui.newJudge = true; rerender(); },
  'invite-resend': (el) => { const u = resendInvite(el.dataset.role, el.dataset.id); if (u) toast(`Приглашение отправлено ещё раз: ${u.email || u.name}`); rerender(); },
  'judge-new-link': () => { ui.newJudge = true; location.hash = '#/org/judges'; },
  'judge-cancel': () => { ui.newJudge = false; ui.editJudge = null; rerender(); },
  'part-new-link': () => { ui.newParticipant = true; location.hash = '#/org/participants'; },
  'part-cancel': () => { ui.newParticipant = false; rerender(); },
  'theme-preset': (el) => { const c = st().championship; c.theme = { preset: el.dataset.id, brand: null, cta: null, bg: c.theme?.bg || 'theme' }; save(); toast('Тема применена'); rerender(); },
  'theme-reset': () => { const c = st().championship; c.theme = { ...(c.theme || {}), brand: null, cta: null }; save(); rerender(); },
  'champ-logo-remove': () => { st().championship.logo = null; save(); toast('Логотип убран'); rerender(); },
  'mark-paid': (el) => { const p = partById(el.dataset.id); if (p) { p.paid = true; save(); toast(`Оплата отмечена: ${p.name}`); rerender(); } },
  remind: (el) => toast(el.dataset.who === 'all' ? 'Напоминание отправлено всем, кто не закончил' : `Напоминание отправлено: ${el.dataset.who}`),
  'demo-only': () => toast('Импорт появится вместе с сервером, сейчас это демо'),
  'add-crit': (el) => {
    const n = nomById(el.dataset.nom);
    const last = n.criteria[n.criteria.length - 1];
    n.criteria.push({ id: 'c' + Date.now().toString(36), group: last?.group || 'Критерии', name: 'Новый критерий', max: 5, hint: '' });
    save();
    rerender();
  },
  'del-crit': (el) => {
    const n = nomById(el.dataset.nom);
    const i = Number(el.dataset.i);
    const scored = sheetsOfNom(n.id).some((sh) => sh.v?.[n.criteria[i].id] != null);
    if (scored && !confirmTwice(`del-crit:${n.id}:${i}`, 'По этому критерию уже стоят оценки судей. Нажмите ещё раз, чтобы удалить его вместе с оценками')) return;
    const [c] = n.criteria.splice(i, 1);
    save();
    toast(`Критерий «${c.name}» удалён, проценты пересчитаны`);
    rerender();
  },
  'er-open': (el) => {
    const s = st();
    const r = s.editRequests.find((x) => x.id === el.dataset.id);
    const sh = s.sheets[r.code]?.[r.judgeId];
    if (sh) sh.unlocked = true;
    r.status = 'opened';
    save();
    toast('Ведомость открыта: судья может поправить оценку');
    rerender();
  },
  'er-close': (el) => { const r = st().editRequests.find((x) => x.id === el.dataset.id); r.status = 'closed'; save(); rerender(); },
  'ap-resolve': (el) => {
    const a = st().appeals.find((x) => x.id === el.dataset.id);
    a.status = el.dataset.v;
    a.reply = (document.getElementById('ap-reply-' + a.id)?.value || '').trim();
    a.doneAt = Date.now();
    save();
    toast('Ответ отправлен участнику');
    rerender();
  },
  'set-tiebreak': (el) => { st().settings.tieBreak = el.dataset.v; save(); rerender(); },
  'set-tie': (el) => { st().settings.tieRule = el.dataset.tie; save(); rerender(); },
  'set-rule': (el) => { st().settings.placeRule = el.dataset.rule; save(); rerender(); },
  'add-prize': () => {
    const { code, judgeId } = ui.prizeDraft;
    if (!code || !judgeId) { toast('Выберите работу и судью'); return; }
    if (st().prizes.some((p) => p.code === code && p.judgeId === judgeId)) { toast('Этот судья уже отметил эту работу спец-призом'); return; }
    st().prizes.push({ id: 'pr' + Date.now().toString(36), code, judgeId });
    ui.prizeDraft = { code: '', judgeId: '' };
    save();
    toast('Спец-приз добавлен');
    rerender();
  },
  'del-prize': (el) => {
    const s = st();
    s.prizes = s.prizes.filter((p) => p.id !== el.dataset.id);
    save();
    rerender();
  },
};

// Фото для страницы чемпионата: уменьшаем до max px по длинной стороне и сжимаем в JPEG, чтобы поместилось в хранилище браузера.
function fitPhoto(file, max) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error('Нужна картинка JPG, PNG или WebP')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Это не картинка')); };
    img.src = url;
  });
}
const GALLERY_MAX = 8;
/** Сохраняет настройки страницы; если хранилище браузера переполнено, откатывает изменение. */
function savePage(next, okText) {
  const c = st().championship;
  const prev = c.page;
  c.page = next;
  try { localStorage.setItem('predragovic.state', JSON.stringify(st())); toast(okText); } catch (e) { c.page = prev; toast('Не хватило места в браузере. В демо картинки хранятся прямо в нём, уберите часть фото'); }
  rerender();
}

function fitLogo(file) {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      if (file.size > 300 * 1024) { reject(new Error('SVG больше 300 КБ')); return; }
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error('Не удалось прочитать файл'));
      fr.readAsDataURL(file);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 256;
      const cv = document.createElement('canvas');
      cv.width = S; cv.height = S;
      const ctx = cv.getContext('2d');
      const k = Math.max(S / img.width, S / img.height);
      const w = img.width * k; const h = img.height * k;
      ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Это не картинка')); };
    img.src = url;
  });
}

// Все ведомости работ номинации — чтобы не дать правке критериев разойтись с уже выставленными оценками.
const sheetsOfNom = (nomId) => st().works.filter((w) => w.nom === nomId).flatMap((w) => Object.values(st().sheets[w.code] || {}));

export const forms = {
  'org-judge': (form) => {
    const d = Object.fromEntries(new FormData(form).entries());
    const nomIds = [...form.querySelectorAll('input[name="nom"]:checked')].map((x) => x.value);
    if (!d.name?.trim()) { toast('Укажите имя и фамилию'); form.name.focus(); return; }
    if (!d.email?.trim()) { toast('Нужна почта: по ней судья войдёт'); form.email.focus(); return; }
    if (!isEmail(d.email)) { toast('Проверьте почту: нужен адрес вида name@example.com'); form.email.focus(); return; }
    const mail = d.email.trim().toLowerCase();
    if (st().judges.some((j) => j.id !== ui.editJudge && (j.email || '').toLowerCase() === mail)) { toast('Судья с такой почтой уже есть'); form.email.focus(); return; }
    if (!nomIds.length) { toast('Отметьте хотя бы одну номинацию'); return; }
    if (ui.editJudge) {
      updateJudge(ui.editJudge, { ...d, nomIds });
      ui.editJudge = null;
      toast('Судья сохранён');
      rerender();
      return;
    }
    const id = addJudge({ ...d, nomIds });
    ui.newJudge = false;
    ui.bridge = { icon: 'ok', title: `Судья ${judgeById(id).short} добавлен`, lead: `Приглашение отправлено на ${d.email.trim()}. Статус «ожидает» сменится на «подтверждено» после первого входа.`,
      actions: [{ label: 'Добавить ещё судью', action: 'judge-new' }, { label: 'К участникам', href: '#/org/participants', primary: true }] };
    rerender();
  },
  'hall-work': (form) => {
    const d = Object.fromEntries(new FormData(form).entries());
    // офлайн одна работа в номинации от участника: в зале у мастера одна модель (ответ эксперта, 27)
    const dup = st().works.find((w) => w.pid === d.pid && w.nom === d.nomId);
    if (dup) { toast(`У участника уже есть работа ${dup.code} в этой номинации`); return; }
    const code = addWork({ nomId: d.nomId, pid: d.pid, cat: d.cat });
    if (!code) { toast('Выберите номинацию'); return; }
    const w = workByCode(code);
    Object.assign(w, { status: 'submitted', hall: true });
    save();
    toast(`Номер работы: ${code}`);
    rerender();
  },
  'org-participant': (form) => {
    const d = Object.fromEntries(new FormData(form).entries());
    if (!d.name?.trim()) { toast('Укажите имя и фамилию'); form.name.focus(); return; }
    if (!d.email?.trim()) { toast('Нужна почта: по ней участник войдёт'); form.email.focus(); return; }
    if (!d.country?.trim()) { toast('Укажите страну'); form.country.focus(); return; }
    const id = addParticipant(d);
    const p = partById(id);
    p.paid = d.paid === 'paid';
    p.free = d.paid === 'free';
    ui.newParticipant = false;
    save();
    ui.bridge = { icon: 'ok', title: `Участник ${p.name} добавлен`, lead: `Приглашение отправлено на ${p.email}. Участник сам подаст работы и загрузит фото.`,
      actions: [{ label: 'Добавить ещё', action: 'part-new' }, { label: 'На обзор', href: '#/org', primary: true }] };
    rerender();
  },
};

export const changes = {
  'champ-plan': (el) => { st().championship.plan = el.value; save(); toast(`Тариф: ${TARIFFS[el.value].name}`); rerender(); },
  'theme-color': (el) => { const c = st().championship; c.theme = { ...(c.theme || { preset: 'berry' }), [el.dataset.key]: el.value }; save(); rerender(); },
  'theme-bg': (el) => { const c = st().championship; c.theme = { ...(c.theme || { preset: 'berry' }), bg: el.value }; save(); rerender(); },
  'champ-lang': (el) => {
    const c = st().championship;
    const set = new Set(c.langs || []);
    if (el.checked) set.add(el.dataset.lang); else set.delete(el.dataset.lang);
    c.langs = [...set];
    save();
    toast(el.checked ? 'Язык подключён' : 'Язык отключён');
    rerender();
  },
  // фото судьи кладём в форму без перерисовки, чтобы не потерять то, что уже введено
  'judge-photo': async (el) => {
    const file = el.files && el.files[0];
    if (!file) return;
    try {
      const src = await fitFace(file);
      document.getElementById('nj-photo').value = src;
      document.getElementById('nj-photo-box').innerHTML = `<img class="ev-face lg" src="${src}" alt="">`;
    } catch (e) { toast(e.message || 'Не удалось загрузить фото'); }
  },
  'page-cover': async (el) => {
    const file = el.files && el.files[0];
    if (!file) return;
    try { savePage({ ...pageOf(st().championship), cover: await fitPhoto(file, 1600), picture: 'photo' }, 'Фото загружено'); } catch (e) { toast(e.message || 'Не удалось загрузить фото'); }
  },
  'page-photos': async (el) => {
    const p = pageOf(st().championship);
    const gallery = [...(p.gallery || [])];
    const files = [...(el.files || [])].slice(0, GALLERY_MAX - gallery.length);
    try {
      for (const file of files) gallery.push({ id: 'g' + Date.now().toString(36) + gallery.length, src: await fitPhoto(file, 900) });
      savePage({ ...p, gallery }, files.length > 1 ? 'Фото добавлены' : 'Фото добавлено');
    } catch (e) { toast(e.message || 'Не удалось загрузить фото'); }
  },
  'venue-field': (el) => { const c = st().championship; c.venue = { ...venueOf(c), [el.dataset.key]: el.value.trim() }; save(); toast('Сохранено'); rerender(); },
  'page-field': (el) => {
    const c = st().championship;
    const v = el.value.trim();
    if (el.dataset.key === 'siteUrl' && v && !/^https?:\/\//i.test(v)) { toast('Адрес сайта должен начинаться с https://'); rerender(); return; }
    c.page = { ...pageOf(c), [el.dataset.key]: v };
    save();
    toast('Сохранено');
    rerender();
  },
  'page-fit': (el) => { const c = st().championship; savePage({ ...pageOf(c), coverFit: el.value }, 'Сохранено'); },
  'page-toggle': (el) => { const c = st().championship; c.page = { ...pageOf(c), [el.dataset.key]: el.checked }; save(); toast('Сохранено'); rerender(); },
  'champ-field': (el) => {
    const key = el.dataset.key;
    const v = el.value.trim();
    const optional = ['about', 'contact', 'short'];
    if (!v && !optional.includes(key)) { toast('Это поле обязательное'); rerender(); return; }
    if (['submitUntil', 'deadline', 'announce'].includes(key)) {
      const c = { ...st().championship, [key]: v };
      const day = (x) => String(x || '').slice(0, 10);
      if (c.submitUntil && c.deadline && c.deadline < c.submitUntil) { toast('Судейство не может закончиться раньше приёма работ'); rerender(); return; }
      if (c.deadline && c.announce && day(c.announce) < day(c.deadline)) { toast('Оглашение не может быть раньше конца судейства'); rerender(); return; }
    }
    st().championship[key] = key === 'short' ? v.slice(0, 3).toUpperCase() : v;
    save();
    toast('Сохранено');
    rerender();
  },
  'champ-logo': async (el) => {
    const file = el.files && el.files[0];
    if (!file) return;
    try {
      st().championship.logo = await fitLogo(file);
      save();
      toast('Логотип загружен');
      rerender();
    } catch (e) {
      toast(e.message || 'Не удалось загрузить логотип');
    }
  },
  'nom-field': (el) => {
    const n = nomById(el.dataset.nom);
    const f = el.dataset.field;
    if (f === 'penaltyMax') { const v = parseNum(el.value); if (v == null || v < 0) { toast('Нужно число'); rerender(); return; } n.penaltyMax = Math.round(v); }
    else if (f === 'photos' || f === 'videos') n[f] = el.value.split(',').map((x) => x.trim()).filter(Boolean);
    else n[f] = el.value.trim();
    save();
    toast('Сохранено');
    rerender();
  },
  'crit-field': (el) => {
    const n = nomById(el.dataset.nom);
    const c = n.criteria[Number(el.dataset.i)];
    if (el.dataset.field === 'max') {
      const v = parseNum(el.value);
      if (!el.value.trim() || v == null || v <= 0) { toast('Максимум должен быть положительным числом'); rerender(); return; }
      const top = Math.max(0, ...sheetsOfNom(n.id).map((sh) => Number(sh.v?.[c.id]) || 0));
      if (v < top) { toast(`Судьи уже ставили по этому критерию до ${num(top)}. Максимум не может быть меньше`); rerender(); return; }
      c.max = v;
    } else {
      const text = el.value.trim();
      if (el.dataset.field === 'name' && !text) { toast('У критерия должно быть название'); rerender(); return; }
      c[el.dataset.field] = text;
    }
    save();
    rerender();
  },
  'crit-tech': (el) => {
    const c = nomById(el.dataset.nom).criteria[Number(el.dataset.i)];
    c.tech = el.checked;
    save();
    rerender();
  },
  'crit-half': (el) => {
    const c = nomById(el.dataset.nom).criteria[Number(el.dataset.i)];
    c.half = el.checked;
    save();
    rerender();
  },
  'crit-judge': (el) => {
    const n = nomById(el.dataset.nom);
    const cur = judgesOfCrit(n, el.dataset.crit);
    const next = el.checked ? [...new Set([...cur, el.dataset.judge])] : cur.filter((x) => x !== el.dataset.judge);
    if (!next.length) { toast('Критерий должен оценивать хотя бы один судья'); rerender(); return; }
    n.split = { ...(n.split || {}), [el.dataset.crit]: next.length === n.judgeIds.length ? null : next };
    save();
    rerender();
  },
  rule: (el) => {
    const v = el.type === 'checkbox' ? el.checked : el.value;
    st().settings[el.dataset.key] = el.dataset.num ? Number(v) : v;
    save();
    toast('Правило сохранено');
    rerender();
  },
  'nom-judge': (el) => {
    const n = nomById(el.dataset.nom);
    const id = el.dataset.judge;
    n.judgeIds = el.checked ? [...new Set([...n.judgeIds, id])] : n.judgeIds.filter((x) => x !== id);
    save();
    rerender();
  },
  'work-cat': (el) => {
    const w = workByCode(el.dataset.code);
    if (!w || !CATEGORIES.some((c) => c.id === el.value)) return;
    w.cat = el.value;
    save();
    toast('Категория работы изменена, места пересчитаны');
    rerender();
  },
  override: (el) => {
    const w = workByCode(el.dataset.code);
    w.override = el.value === '' ? null : Number(el.value);
    save();
    toast(w.override == null ? 'Место считается автоматически' : 'Место назначено вручную');
    rerender();
  },
  'org-score': (el) => {
    const s = st();
    const { code, judge, crit } = el.dataset;
    const n = nomOf(workByCode(code));
    const sh = s.sheets[code]?.[judge];
    if (!sh) return;
    const v = parseNum(el.value);
    const max = crit === 'pen' ? 0 : Number(n.criteria.find((c) => c.id === crit)?.max);
    const min = crit === 'pen' ? -n.penaltyMax : 0;
    if (!el.value.trim()) { toast('Оценка не может быть пустой. Чтобы обнулить, поставьте 0'); rerender(); return; }
    if (v == null || v < min || v > max) { toast(`Допустимо от ${num(min)} до ${num(max)}`); rerender(); return; }
    const half = crit !== 'pen' && n.criteria.find((c) => c.id === crit)?.half;
    if (v % (half ? 0.5 : 1) !== 0) { toast(half ? 'Шаг 0,5 балла' : 'В этом критерии только целые баллы'); rerender(); return; }
    const from = crit === 'pen' ? sh.pen : sh.v[crit];
    if (from === v) return;
    if (crit === 'pen') sh.pen = v; else sh.v[crit] = v;
    s.audit.push({ at: Date.now(), code, judgeId: judge, critName: critName(n, crit), from, to: v });
    save();
    toast({ none: 'Оценка изменена, правка записана в историю', participant: 'Оценка изменена, участник увидит отметку', judge: 'Оценка изменена, судья увидит отметку' }[editNoticeTo()]);
    rerender();
  },
  th: (el) => {
    const v = parseNum(el.value);
    if (!el.value.trim() || v == null || v < 0 || v > 100) { toast('Порог от 0 до 100'); rerender(); return; }
    const row = [...st().settings.thresholds[el.dataset.cat]];
    row[Number(el.dataset.i)] = v;
    if (row[0] < row[1] || row[1] < row[2]) { toast('Порог 1 места не может быть ниже порога 2 места, а 2 места ниже 3'); rerender(); return; }
    st().settings.thresholds[el.dataset.cat][Number(el.dataset.i)] = v;
    save();
    rerender();
  },
  setting: (el) => {
    const v = parseNum(el.value);
    if (!el.value.trim() || v == null || v < 0) { toast('Нужно число'); rerender(); return; }
    st().settings[el.dataset.key] = el.dataset.key === 'rankMin' ? v : Math.round(v);
    save();
    rerender();
  },
  'prize-draft': (el) => { ui.prizeDraft[el.dataset.field] = el.value; },
};
