// Экран церемонии награждения: для проектора в зале. Организатор открывает номинации одну за другой,
// места показываются от третьего к первому, в конце — Гран-при. Без шапки и меню, крупно.
import { st, ui, partById } from '../store.js';
import { result, placeOf, grandPrixAll } from '../scoring.js';
import { esc, pct, catName, rerender, I, CATEGORIES } from '../ui.js';

const catOrder = (c) => CATEGORIES.findIndex((x) => x.id === c);

/** Слайды церемонии: по одному на номинацию с призёрами, затем Гран-при по направлениям. */
function slides() {
  const s = st();
  const noms = s.nominations.map((n) => {
    const rows = s.works.filter((w) => w.nom === n.id && (w.status || 'submitted') === 'submitted')
      .map((w) => ({ w, pct: result(w).pct, place: placeOf(w).place }))
      .filter((x) => x.place >= 1 && x.place <= 3)
      .sort((a, b) => b.place - a.place || catOrder(a.w.cat) - catOrder(b.w.cat)); // сначала третьи места, первое — последним
    return { kind: 'nom', title: n.name, rows };
  }).filter((x) => x.rows.length);
  const gp = grandPrixAll().filter((g) => g.awarded).map((g) => ({ kind: 'gp', title: g.block?.name || '', win: g.rows.find((r) => r.title === 'gp') })).filter((x) => x.win);
  return [...noms, ...gp];
}

export function render() {
  const all = slides();
  const c = st().championship;
  const state = ui.ceremony || { i: -1, shown: 0 };
  const exit = `<a class="btn s cer-exit" href="#/org/places">${I.left}<span>Выйти</span></a>`;
  if (!all.length) return `<div class="ceremony">${exit}<div class="cer-in"><h1>Пока некого награждать</h1><p class="cer-sub">Призовые места появятся, когда судьи отправят оценки.</p></div></div>`;

  if (state.i < 0) {
    return `
    <div class="ceremony">${exit}
      <div class="cer-in">
        <span class="cer-kicker">Церемония награждения</span>
        <h1 data-no-i18n>${esc(c.name)}</h1>
        <p class="cer-sub">${all.filter((x) => x.kind === 'nom').length} номинаций с призёрами · Гран-при: ${all.filter((x) => x.kind === 'gp').length}</p>
        <button class="btn primary cer-next" data-action="cer-next" autofocus>Начать</button>
        <p class="cer-hint">Выведите эту вкладку на проектор. Дальше листайте кнопкой, пробелом или стрелкой вправо.</p>
      </div>
    </div>`;
  }
  if (state.i >= all.length) {
    return `
    <div class="ceremony">${exit}
      <div class="cer-in">
        <span class="cer-kicker">Поздравляем победителей</span>
        <h1 data-no-i18n>${esc(c.name)}</h1>
        <p class="cer-sub">Оценки и комментарии судей доступны в кабинете каждого участника.</p>
        <button class="btn cer-next" data-action="cer-restart">Показать с начала</button>
      </div>
    </div>`;
  }

  const sl = all[state.i];
  const progress = `<span class="cer-progress">${state.i + 1} / ${all.length}</span>`;
  if (sl.kind === 'gp') {
    const open = state.shown > 0;
    return `
    <div class="ceremony">${exit}${progress}
      <div class="cer-in">
        <span class="cer-kicker">Гран-при · <span>${esc(sl.title)}</span></span>
        ${open ? `<div class="cer-gp">${I.trophy.replace('<svg', '<svg width="72" height="72"')}<h1 data-no-i18n>${esc(sl.win.p.name)}</h1><p class="cer-sub" data-no-i18n>${sl.win.works.map((code, k) => `${esc(code)} · ${pct(sl.win.pcts[k])}`).join('    ')}</p></div>` : '<div class="cer-wait">?</div>'}
        <button class="btn primary cer-next" data-action="cer-next" autofocus>${open ? 'Дальше' : 'Назвать обладателя'}</button>
      </div>
    </div>`;
  }
  const rest = sl.rows.length - state.shown;
  return `
    <div class="ceremony">${exit}${progress}
      <div class="cer-in">
        <span class="cer-kicker">Номинация</span>
        <h1>${esc(sl.title)}</h1>
        <div class="cer-rows">
          ${sl.rows.map((x, k) => {
            const p = partById(x.w.pid);
            return k < state.shown
              ? `<div class="cer-row p${x.place}"><span class="cer-place">${x.place}</span><div class="col" style="gap:2px;min-width:0"><b class="cer-name" data-no-i18n>${esc(p?.name || '')}</b><span class="cer-meta">${esc(x.w.code)} · ${catName(x.w.cat)} · ${pct(x.pct)}</span></div></div>`
              : `<div class="cer-row hidden"><span class="cer-place">${x.place}</span><span class="cer-meta">${catName(x.w.cat)}</span></div>`;
          }).join('')}
        </div>
        <button class="btn primary cer-next" data-action="cer-next" autofocus>${rest > 0 ? 'Открыть следующее место' : 'Следующая номинация'}</button>
      </div>
    </div>`;
}

function next() {
  const all = slides();
  const state = ui.ceremony || { i: -1, shown: 0 };
  const sl = all[state.i];
  const total = sl ? (sl.kind === 'gp' ? 1 : sl.rows.length) : 0;
  ui.ceremony = sl && state.shown < total ? { i: state.i, shown: state.shown + 1 } : { i: state.i + 1, shown: 0 };
  rerender();
}

export const actions = {
  'cer-next': next,
  'cer-restart': () => { ui.ceremony = { i: -1, shown: 0 }; rerender(); },
};

/** Пробел и стрелка вправо листают церемонию — так удобнее с пультом-кликером. */
export function onKey(e) {
  if (!document.querySelector('.ceremony') || !['ArrowRight', ' ', 'PageDown'].includes(e.key)) return false;
  e.preventDefault();
  next();
  return true;
}
