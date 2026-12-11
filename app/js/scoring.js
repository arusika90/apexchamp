// Подсчёт баллов, процентов, мест и Гран-при. Вся «математика чемпионата» — здесь.
import { st, nomOf, worksOfNom, workByCode, partById, liveWorks, workStatus } from './store.js';

export const maxOf = (nom) => nom.criteria.reduce((a, c) => a + (Number(c.max) || 0), 0);

// Штраф вычитается из суммы, но итог судьи по работе не уходит ниже нуля.
export function sheetTotal(sh, nom, jid = null) {
  if (!sh) return null;
  let t = 0;
  for (const c of critsOf(nom, jid)) {
    const v = sh.v[c.id];
    if (v != null && v !== '') t += Number(v);
  }
  return Math.max(0, t + (Number(sh.pen) || 0));
}

const isOffline = () => st().championship?.format === 'offline';

/** Кто оценивает критерий. Онлайн — все судьи номинации. Офлайн — как распределили на брифинге (nom.split), по умолчанию все. */
export function judgesOfCrit(nom, critId) {
  const list = isOffline() && nom.split?.[critId];
  return list && list.length ? nom.judgeIds.filter((j) => list.includes(j)) : nom.judgeIds;
}

/** Критерии, которые оценивает судья (без судьи — все критерии номинации). */
export const critsOf = (nom, jid = null) => (jid ? nom.criteria.filter((c) => judgesOfCrit(nom, c.id).includes(jid)) : nom.criteria);
export const isSplit = (nom) => isOffline() && nom.criteria.some((c) => judgesOfCrit(nom, c.id).length < nom.judgeIds.length);

export const filledCount = (sh, nom, jid = null) => (sh ? critsOf(nom, jid).filter((c) => sh.v[c.id] != null).length : 0);
export const isComplete = (sh, nom, jid = null) => !!sh && filledCount(sh, nom, jid) === critsOf(nom, jid).length && (sh.comment || '').trim().length > 0;

export function groupsOf(nom, jid = null) {
  const out = [];
  for (const c of critsOf(nom, jid)) {
    const g = c.group || 'Критерии';
    let grp = out.find((x) => x.name === g);
    if (!grp) { grp = { name: g, items: [], max: 0 }; out.push(grp); }
    grp.items.push(c);
    grp.max += Number(c.max) || 0;
  }
  return out;
}

export function activeJudges(work) {
  const nom = nomOf(work);
  const sh = st().sheets[work.code] || {};
  return nom.judgeIds.filter((j) => sh[j]?.status !== 'recused');
}

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// Процент работы. Онлайн каждый судья оценивает все критерии: сумма баллов отправивших судей / (их число × максимум).
// Офлайн критерии могут быть распределены между судьями: по каждому критерию берётся среднее оценивших его судей,
// средние складываются, штраф — среднее штрафов, всё делится на максимум. Когда все оценивают всё, это та же формула.
export function result(work) {
  const nom = nomOf(work);
  const max = maxOf(nom);
  const sheets = st().sheets[work.code] || {};
  const active = activeJudges(work);
  const sentIds = active.filter((j) => sheets[j]?.status === 'sent');
  if (!sentIds.length || !max) return { pct: null, sent: 0, of: active.length, totals: [], max, spread: 0, sentIds: [] };
  const totals = sentIds.map((j) => sheetTotal(sheets[j], nom, j));
  let pctVal;
  if (isSplit(nom)) {
    let sum = 0;
    for (const c of nom.criteria) {
      const a = avg(judgesOfCrit(nom, c.id).filter((j) => sentIds.includes(j)).map((j) => Number(sheets[j].v[c.id]) || 0));
      if (a != null) sum += a;
    }
    sum += avg(sentIds.map((j) => Number(sheets[j].pen) || 0)) || 0;
    pctVal = Math.max(0, sum) / max;
  } else {
    pctVal = totals.reduce((a, b) => a + b, 0) / (sentIds.length * max);
  }
  return {
    pct: pctVal,
    sent: sentIds.length,
    of: active.length,
    totals, max, sentIds,
    spread: isSplit(nom) ? 0 : (Math.max(...totals) - Math.min(...totals)) / max,
  };
}

/** Баллы за технику: сумма средних по критериям с отметкой «техника». Нужна, чтобы развести работы с равным процентом. */
export function techScore(work) {
  const nom = nomOf(work);
  const tech = nom.criteria.filter((c) => c.tech);
  if (!tech.length) return null;
  const sheets = st().sheets[work.code] || {};
  const sent = activeJudges(work).filter((j) => sheets[j]?.status === 'sent');
  let sum = 0;
  for (const c of tech) {
    const a = avg(judgesOfCrit(nom, c.id).filter((j) => sent.includes(j)).map((j) => Number(sheets[j].v[c.id]) || 0));
    if (a != null) sum += a;
  }
  return Math.round(sum * 100) / 100;
}

const p100 = (frac) => Math.round(frac * 10000) / 100;

// Места внутри номинации и категории. Порог даёт «право» на место; если несколько работ претендуют
// на одно место, при tieRule = 'shift' места распределяются по баллам: лучшая берёт его, следующие сдвигаются ниже.
function placesFor(nomId, cat) {
  const s = st();
  const th = s.settings.thresholds[cat] || [];
  const byTech = s.settings.tieBreak !== 'share';
  const rows = worksOfNom(nomId)
    .filter((w) => w.cat === cat)
    .map((w) => ({ w, p: result(w).pct }))
    .filter((x) => x.p != null)
    .map((x) => ({ ...x, p: p100(x.p), t: byTech ? techScore(x.w) : null }))
    .sort((a, b) => b.p - a.p || (b.t ?? 0) - (a.t ?? 0));
  const out = {};
  let prevPlace = 0;
  let prevP = null;
  let prevT = null;
  for (const r of rows) {
    let base = 0;
    for (let i = 0; i < th.length; i++) if (r.p >= Number(th[i])) { base = i + 1; break; }
    if (!base) { out[r.w.code] = 0; continue; }
    let place = base;
    if (s.settings.tieRule !== 'share' && prevPlace) {
      place = r.p === prevP && r.t === prevT ? prevPlace : Math.max(base, prevPlace + 1);
    }
    if (place > th.length) place = 0;
    out[r.w.code] = place;
    if (place) { prevPlace = place; prevP = r.p; prevT = r.t; }
  }
  return out;
}

export function autoPlace(work, res = result(work)) {
  const s = st();
  if (res.pct == null) return null;
  const p = p100(res.pct);
  const rule = s.settings.placeRule;
  if (rule === 'manual') return 0;
  if (rule === 'thresholds') return placesFor(work.nom, work.cat)[work.code] ?? 0;
  // Рейтинг внутри номинации и категории, равные проценты делят место.
  const byTech = s.settings.tieBreak !== 'share';
  const t = byTech ? techScore(work) : null;
  const better = worksOfNom(work.nom)
    .filter((w) => w.cat === work.cat && w.code !== work.code)
    .map((w) => ({ q: result(w).pct, t: byTech ? techScore(w) : null }))
    .filter((x) => x.q != null && (p100(x.q) > p || (p100(x.q) === p && byTech && (x.t ?? 0) > (t ?? 0)))).length;
  const rank = better + 1;
  return rank <= 3 && p >= Number(s.settings.rankMin) ? rank : 0;
}

export function placeOf(work) {
  const manual = work.override !== null && work.override !== undefined;
  return { place: manual ? work.override : autoPlace(work), manual };
}

// Сколько не хватило до следующего места (только для правила порогов).
export function gapToNext(work) {
  const s = st();
  if (s.settings.placeRule !== 'thresholds') return null;
  const r = result(work);
  if (r.pct == null) return null;
  const { place } = placeOf(work);
  const th = s.settings.thresholds[work.cat] || [];
  const target = place === 0 ? th.length : place - 1;
  if (!target || target > th.length) return null;
  const need = Number(th[target - 1]) - p100(r.pct);
  return need > 0 ? { place: target, need } : null;
}

export function groupBreakdown(work) {
  const nom = nomOf(work);
  const r = result(work);
  const sheets = st().sheets[work.code] || {};
  const groups = groupsOf(nom).map((g) => {
    const sums = r.sentIds.map((j) => g.items.reduce((a, c) => a + (Number(sheets[j].v[c.id]) || 0), 0));
    return { name: g.name, max: g.max, avg: sums.length ? sums.reduce((a, b) => a + b, 0) / sums.length : null };
  });
  const pens = r.sentIds.map((j) => Number(sheets[j].pen) || 0);
  const pen = pens.length ? pens.reduce((a, b) => a + b, 0) / pens.length : 0;
  return { groups, pen };
}

// Гран-при — отдельно в каждом направлении (блоке). Претенденты — участники с призовыми местами в блоке,
// счёт — сумма процентов их призовых работ. Гран-при определяется, только если претендентов не меньше gpMin.
export function grandPrixBlock(blockId) {
  const s = st();
  const by = {};
  for (const w of liveWorks()) {
    const nom = s.nominations.find((n) => n.id === w.nom);
    if (!nom || nom.block !== blockId) continue;
    const { place } = placeOf(w);
    if (!place || place < 1) continue;
    const r = result(w);
    if (r.pct == null) continue;
    (by[w.pid] = by[w.pid] || { works: [], pcts: [], places: [] });
    by[w.pid].works.push(w.code); by[w.pid].pcts.push(r.pct); by[w.pid].places.push(place);
  }
  const rows = Object.entries(by)
    .map(([pid, x]) => ({ p: partById(pid), works: x.works, pcts: x.pcts, places: x.places, sum: x.pcts.reduce((a, b) => a + p100(b), 0) }))
    .filter((r) => r.p)
    .sort((a, b) => b.sum - a.sum);
  const min = Number(s.settings.gpMin) || 3;
  const awarded = rows.length >= min;
  const vice = Math.max(0, Number(s.settings.gpVice) || 0); // вице-Гран-при: по умолчанию нет, организатор может добавить
  rows.forEach((r, i) => { r.title = awarded && i === 0 ? 'gp' : awarded && i <= vice ? 'vice' : null; });
  return { block: s.blocks.find((b) => b.id === blockId), rows, awarded, min, vice };
}

export function grandPrixAll() {
  return st().blocks.map((b) => grandPrixBlock(b.id));
}

// Совместимость: список всех победителей Гран-при по направлениям.
export function grandPrix() {
  return grandPrixAll().flatMap((g) => g.rows.filter((r) => r.title === 'gp').map((r) => ({ ...r, blockName: g.block?.name })));
}

export function placeSummary() {
  const out = { 1: 0, 2: 0, 3: 0, 0: 0, none: 0 };
  for (const w of st().works) {
    const { place } = placeOf(w);
    if (place == null) out.none++; else out[place]++;
  }
  return out;
}

export function judgeStats(jid) {
  const s = st();
  const out = { assigned: 0, sent: 0, draft: 0, recused: 0, none: 0 };
  for (const w of s.works) {
    if (workStatus(w) !== 'submitted') continue; // черновик судья не видит
    if (!nomOf(w).judgeIds.includes(jid)) continue;
    out.assigned++;
    const stt = s.sheets[w.code]?.[jid]?.status || 'none';
    out[stt]++;
  }
  out.left = out.assigned - out.sent - out.recused;
  return out;
}

export function progress(nomId = null) {
  const s = st();
  let expected = 0;
  let sent = 0;
  for (const w of s.works) {
    if (workStatus(w) !== 'submitted') continue;
    if (nomId && w.nom !== nomId) continue;
    const act = activeJudges(w);
    expected += act.length;
    sent += act.filter((j) => s.sheets[w.code]?.[j]?.status === 'sent').length;
  }
  return { expected, sent, frac: expected ? sent / expected : 0 };
}

export const ownerOf = (work) => partById(work.pid);
