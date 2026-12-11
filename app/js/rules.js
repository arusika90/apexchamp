// Правила судейства, которые зависят от формата чемпионата: кому сообщать о правке оценки и когда открыта апелляция.
// Значения по умолчанию взяты из ответов эксперта; организатор меняет их на экране «Места и Гран-при».
import { st } from './store.js';
import { result } from './scoring.js';

const DAY = 86400000;
const offline = () => st().championship.format === 'offline';

/** Кому сообщить, что организатор изменил оценку судьи: 'none' | 'participant' | 'judge'. */
export function editNoticeTo() {
  const v = st().settings.editNotice || 'auto';
  return v === 'auto' ? (offline() ? 'participant' : 'none') : v;
}

/** Можно ли сейчас оспорить оценку работы. Офлайн — как только все судьи оценили работу и до оглашения;
 *  онлайн — после оглашения, appealDays дней. */
export function appealWindow(work) {
  const s = st();
  if (s.settings.appeals === false) return { open: false };
  const stage = s.championship.stage;
  if (offline()) {
    const r = result(work);
    return { open: stage === 'judging' && r.sent > 0 && r.sent === r.of, until: null };
  }
  if (stage !== 'published') return { open: false };
  const from = s.championship.publishedAt || Date.parse(String(s.championship.announce || '').slice(0, 10)) || Date.now();
  const until = from + (Number(s.settings.appealDays) || 3) * DAY;
  return { open: Date.now() < until, until };
}

export const appealsOf = (code) => (st().appeals || []).filter((a) => a.code === code);
export const openRequests = () => (st().editRequests || []).filter((r) => r.status === 'open');
export const openAppeals = () => (st().appeals || []).filter((a) => a.status === 'open');
