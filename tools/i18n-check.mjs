// Проверка переводов демо: рендерит экраны во многих состояниях и печатает тексты, которых нет в словаре.
// Запуск из корня проекта:  node tools/i18n-check.mjs        (английский)
//                           LANG_CHECK=es node tools/i18n-check.mjs
// Новые переводы добавляются через tools/i18n-add.py.
const A = new URL('../app/js/', import.meta.url).href;
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.document = { documentElement: { style: { setProperty() {}, removeProperty() {} }, classList: { toggle() {} } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null }), addEventListener() {} };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#000' });
globalThis.window = { dispatchEvent() {}, addEventListener() {}, matchMedia: () => ({ matches: false }) };
globalThis.CustomEvent = class {};

const store = await import(A + 'store.js');
const pe = await import(A + 'personas.js');
const i18n = await import(A + 'i18n.js');
await i18n.loadLang(process.env.LANG_CHECK || 'en');
const V = {};
for (const n of ['roles', 'design', 'results', 'org', 'judge', 'participant', 'owner', 'setup', 'common', 'pricing', 'landing', 'research', 'dist', 'ceremony', 'event']) {
  try { V[n] = await import(A + 'views/' + n + '.js'); } catch (e) { console.error('не загрузился экран', n, e.message); }
}
const gate = await import(A + 'gate.js');
const s = store.load();
const ui = store.ui;
const html = [];
const run = (fn) => { try { const h = fn(); if (typeof h === 'string') html.push(h); } catch (e) { /* состояние не для этого экрана */ } };
const names = () => [...(s.participants || []), ...(s.judges || []), ...(s.judgeApps || []), ...(s.distributors || []).flatMap((d) => [{ name: d.person }, ...d.orgs]), ...(s.directOrgs || [])].map((x) => x.name).concat((s.tenants || []).map((x) => x.orgName));
i18n.setNameSource(names);

const viewsOf = (role) => ({
  org: [V.org.dashboard, V.org.nominations, V.org.judges, V.org.participants, V.org.places, V.org.settings, ...s.works.slice(0, 30).map((w) => () => V.org.work(w.code)), ...s.nominations.map((n) => () => V.org.nomination(n.id))],
  judge: [V.judge.list, ...s.works.slice(0, 30).map((w) => () => V.judge.sheet(w.code))],
  part: [V.participant.home], guest: [V.results.render], designer: [V.design.render],
  researcher: [V.research.list, () => V.research.doc('market')],
  dist: [V.dist.home, V.dist.agent],
  owner: [() => V.dist.ownerView('d1'), V.owner.console_, ...(s.tenants || []).map((t) => () => V.owner.tenant(t.id))],
}[role] || []);

const flagSets = [
  {}, { newWork: true }, { editProfile: true }, { newParticipant: true }, { newJudge: true }, { editJudge: 'j1' }, { hallWork: true }, { navOpen: true },
  { roleModal: true }, { stageAsk: 'submission' }, { stageAsk: 'judging' }, { stageAsk: 'published' },
  { settingsTab: 'main' }, { settingsTab: 'dates' }, { settingsTab: 'page' }, { settingsTab: 'design' },
  { resultsBlock: 'gp' }, { judgeApplied: true }, { orgNomTab: 'setup' },
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ setupStep: i })),
];
const base = JSON.parse(JSON.stringify(ui));
for (const format of ['online', 'offline']) {
  s.championship.format = format;
  for (const role of Object.keys(pe.PERSONAS)) for (const pr of pe.PERSONAS[role]) {
    if (pr.stage) s.championship.stage = pr.stage;
    if (pr.preset) s.ownerPreset = pr.preset;
    s.session = { role, id: pr.user || null };
    for (const f of flagSets) {
      Object.assign(ui, JSON.parse(JSON.stringify(base)), f);
      const vs = viewsOf(role);
      (Object.keys(f).length && vs.length > 8 ? vs.slice(0, 8) : vs).forEach(run);
      if (role === 'org') run(V.setup.render);
    }
  }
  // апелляции и запросы на правку: по одной на первую работу
  s.appeals = [{ id: 'a1', code: s.works[0].code, pid: s.works[0].pid, text: 'x', at: 0, status: 'open' }, { id: 'a2', code: s.works[0].code, pid: s.works[0].pid, text: 'y', at: 0, status: 'changed', reply: 'z' }];
  s.editRequests = [{ id: 'r1', code: s.works[0].code, judgeId: s.nominations.find((n) => n.id === s.works[0].nom).judgeIds[0], at: 0, status: 'open' }];
  s.session = { role: 'org', id: null }; run(V.org.dashboard); run(() => V.org.work(s.works[0].code));
  for (const stage of ['judging', 'published']) { s.championship.stage = stage; s.session = { role: 'part', id: s.works[0].pid }; Object.assign(ui, { expanded: { [s.works[0].code]: true }, appealFor: s.works[0].code }); run(V.participant.home); }
  s.appeals = []; s.editRequests = [];
  // гость, тарифы, церемония
  for (const stage of ['submission', 'judging', 'published']) {
    s.championship.stage = stage;
    s.session = null; run(V.results.render);
    s.session = { role: 'org', id: null };
    for (const c of [{ i: -1, shown: 0 }, { i: 0, shown: 0 }, { i: 0, shown: 9 }, { i: 16, shown: 1 }, { i: 99, shown: 0 }]) { ui.ceremony = c; run(V.ceremony.render); }
  }
}
s.session = null;
for (const pf of ['online', 'offline']) { ui.pricingFormat = pf; run(V.pricing.render); }
run(V.landing.render);
run(() => gate.renderLogin('Пароль не подошёл'));

// Текст из вёрстки: без тегов, без кусков с data-no-i18n, плюс подписи в атрибутах.
const segs = new Set();
for (let h of html) {
  for (let k = 0; k < 4; k++) h = h.replace(/<(\w+)[^>]*\sdata-no-i18n[^>]*>[^<]*(?:<(?!\/\1>)[^<]*)*<\/\1>/g, '<skip>'); // граница, как отдельный текстовый узел в браузере
  for (const m of h.matchAll(/\s(?:title|placeholder|aria-label|alt)="([^"]*)"/g)) segs.add(m[1]);
  h = h.replace(/<(script|style|textarea)[\s\S]*?<\/\1>/g, ' ');
  for (const part of h.split(/<[^>]+>/)) {
    const t = part.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
    if (t) segs.add(t);
  }
}
i18n.misses.clear();
for (const t of segs) i18n.translate(t);
const miss = [...i18n.misses].sort();
console.log(`экранов ${html.length}, кусков текста ${segs.size}, без перевода ${miss.length}`);
for (const m of miss) console.log(m);
