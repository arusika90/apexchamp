// Настройка чемпионата организатором: направления и номинации с критериями, описание, даты и правила мест.
import { useState, type FormEvent } from 'react';
import { api, type Discipline, type Division, type Judge, type Nomination, type Settings as SettingsData } from '../api';
import { num, t, tn } from '../i18n';
import { ErrorNote, Field, Loading, useAction, useData } from '../ui';

// ---------- номинации ----------

interface CriterionDraft { group: string; name: string; hint: string; maxPoints: string }
interface AngleDraft { name: string; hint: string }
interface Draft {
  id: string | null; disciplineId: string; name: string; codePrefix: string; penaltyMax: string; penaltyHint: string;
  criteria: CriterionDraft[]; angles: AngleDraft[]; judgeIds: string[];
}
const emptyCriterion = (): CriterionDraft => ({ group: '', name: '', hint: '', maxPoints: '' });
const emptyAngle = (): AngleDraft => ({ name: '', hint: '' });
const newDraft = (disciplineId: string, judgeIds: string[]): Draft => ({
  id: null, disciplineId, name: '', codePrefix: '', penaltyMax: '0', penaltyHint: '',
  criteria: [emptyCriterion()], angles: [emptyAngle()], judgeIds,
});
const toDraft = (n: Nomination): Draft => ({
  id: n.id, disciplineId: n.disciplineId, name: n.name, codePrefix: n.codePrefix, penaltyMax: String(n.penaltyMax), penaltyHint: n.penaltyHint ?? '',
  criteria: n.criteria.map((c) => ({ group: c.group ?? '', name: c.name, hint: c.hint ?? '', maxPoints: String(c.maxPoints) })),
  angles: n.angles.map((a) => ({ name: a.name, hint: a.hint ?? '' })), judgeIds: n.judgeIds,
});
const toNumber = (s: string) => Number(String(s).replace(',', '.'));

export function Nominations({ champId }: { champId: string }) {
  const base = `/championships/${champId}`;
  const list = useData(() => api.get<Nomination[]>(`${base}/nominations`), [champId]);
  const disciplines = useData(() => api.get<Discipline[]>(`${base}/disciplines`), [champId]);
  const judges = useData(() => api.get<Judge[]>(`${base}/judges`), [champId]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [newDiscipline, setNewDiscipline] = useState('');
  const { run, error, busy } = useAction();
  if (!list.data || !disciplines.data || !judges.data) return list.error ? <ErrorNote text={list.error} /> : <Loading />;
  const judgeName = (id: string) => judges.data!.find((j) => j.id === id)?.name ?? '—';
  const reload = () => Promise.all([list.reload(), disciplines.reload()]);

  const addDiscipline = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await api.post(`${base}/disciplines`, { name: newDiscipline }); setNewDiscipline(''); await disciplines.reload(); });
  };
  const removeDiscipline = (id: string) => run(async () => { await api.del(`${base}/disciplines/${id}`); await disciplines.reload(); });
  const removeNomination = (n: Nomination) => {
    if (!window.confirm(`${t('nom.deleteConfirm')} «${n.name}»?`)) return;
    run(async () => { await api.del(`${base}/nominations/${n.id}`); await list.reload(); });
  };

  if (draft) {
    return <NominationForm base={base} draft={draft} disciplines={disciplines.data} judges={judges.data}
      onCancel={() => setDraft(null)} onSaved={async () => { setDraft(null); await reload(); }} />;
  }
  return (
    <div className="stack" style={{ gap: 20 }}>
      <section className="card stack" style={{ gap: 12 }}>
        <div className="col" style={{ gap: 4 }}><h3>{t('nom.disciplines')}</h3><span className="small muted">{t('nom.disciplinesHint')}</span></div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {disciplines.data.map((d) => {
            const used = list.data!.some((n) => n.disciplineId === d.id);
            return (
              <span className="chip" key={d.id}>
                {d.name}
                {!used && <button className="icon-btn" style={{ width: 22, height: 22, marginLeft: 6 }} disabled={busy} aria-label={`${t('app.delete')}: ${d.name}`} onClick={() => removeDiscipline(d.id)}>×</button>}
              </span>
            );
          })}
          {disciplines.data.length === 0 && <span className="small muted">{t('nom.noDisciplines')}</span>}
        </div>
        <form className="row" style={{ gap: 8, maxWidth: 480 }} onSubmit={addDiscipline}>
          <input className="input s" required placeholder={t('nom.disciplinePlaceholder')} aria-label={t('nom.newDiscipline')} value={newDiscipline} onChange={(e) => setNewDiscipline(e.target.value)} />
          <button className="btn s" disabled={busy}>{t('app.add')}</button>
        </form>
      </section>

      <div className="row-between">
        <h3>{t('org.tab.nominations')}</h3>
        <button className="btn primary" disabled={disciplines.data.length === 0}
          onClick={() => setDraft(newDraft(disciplines.data![0].id, judges.data!.map((j) => j.id)))}>{t('nom.new')}</button>
      </div>
      <ErrorNote text={error} />
      <div className="grid-2">
        {list.data.map((n) => (
          <section className="card stack" style={{ gap: 10 }} key={n.id}>
            <div className="row-between"><h3>{n.name}</h3><span className="chip">{n.codePrefix}</span></div>
            <span className="small muted">
              {disciplines.data!.find((d) => d.id === n.disciplineId)?.name} · {n.criteria.length} {tn('org.nom.criteria', n.criteria.length)} · {t('org.nom.max')} {num(n.max)}
              {n.penaltyMax > 0 && ` · ${t('nom.penaltyUpTo')} ${num(n.penaltyMax)}`}
            </span>
            <table className="table compact"><tbody>
              {n.criteria.map((c) => <tr key={c.id}><td className="small">{c.group ? `${c.group} · ` : ''}{c.name}</td><td style={{ textAlign: 'right' }}><b>{num(c.maxPoints)}</b></td></tr>)}
            </tbody></table>
            <span className="small"><b>{t('org.nom.angles')}:</b> {n.angles.map((a) => a.name).join(', ') || '—'}</span>
            <span className="small"><b>{t('org.nom.judges')}:</b> {n.judgeIds.map(judgeName).join(', ') || t('nom.noJudges')}</span>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn s" onClick={() => setDraft(toDraft(n))}>{t('app.edit')}</button>
              <button className="btn s danger" disabled={busy} onClick={() => removeNomination(n)}>{t('app.delete')}</button>
            </div>
          </section>
        ))}
      </div>
      {list.data.length === 0 && <div className="empty">{disciplines.data.length ? t('nom.none') : t('nom.noneNoDiscipline')}</div>}
    </div>
  );
}

function NominationForm({ base, draft, disciplines, judges, onCancel, onSaved }: {
  base: string; draft: Draft; disciplines: Discipline[]; judges: Judge[]; onCancel: () => void; onSaved: () => Promise<void>;
}) {
  const [d, setD] = useState(draft);
  const { run, error, busy } = useAction();
  const max = d.criteria.reduce((sum, c) => sum + (toNumber(c.maxPoints) || 0), 0);
  const setCriterion = (i: number, patch: Partial<CriterionDraft>) => setD({ ...d, criteria: d.criteria.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const setAngle = (i: number, patch: Partial<AngleDraft>) => setD({ ...d, angles: d.angles.map((a, k) => (k === i ? { ...a, ...patch } : a)) });
  const toggleJudge = (id: string) => setD({ ...d, judgeIds: d.judgeIds.includes(id) ? d.judgeIds.filter((x) => x !== id) : [...d.judgeIds, id] });
  const save = (e: FormEvent) => {
    e.preventDefault();
    const body = {
      disciplineId: d.disciplineId, name: d.name, codePrefix: d.codePrefix, penaltyMax: toNumber(d.penaltyMax) || 0, penaltyHint: d.penaltyHint,
      criteria: d.criteria.map((c) => ({ ...c, maxPoints: toNumber(c.maxPoints) })),
      angles: d.angles.filter((a) => a.name.trim()), judgeIds: d.judgeIds,
    };
    run(async () => {
      if (d.id) await api.put(`${base}/nominations/${d.id}`, body); else await api.post(`${base}/nominations`, body);
      await onSaved();
    });
  };
  return (
    <form className="stack" style={{ gap: 20, maxWidth: 860 }} onSubmit={save}>
      <div className="row-between"><h3>{d.id ? t('nom.editTitle') : t('nom.new')}</h3><button type="button" className="btn s" onClick={onCancel}>{t('app.cancel')}</button></div>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="grid-2">
          <Field label={t('nom.name')}><input className="input" required value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
          <Field label={t('nom.discipline')}>
            <select className="input" value={d.disciplineId} onChange={(e) => setD({ ...d, disciplineId: e.target.value })}>
              {disciplines.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
          <Field label={t('nom.prefix')}>
            <input className="input" required maxLength={6} value={d.codePrefix} onChange={(e) => setD({ ...d, codePrefix: e.target.value })} />
            <span className="xs muted">{t('nom.prefixHint')} {d.codePrefix || 'LM-'}101</span>
          </Field>
        </div>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="row-between">
          <div className="col" style={{ gap: 4 }}><h3>{t('nom.criteria')}</h3><span className="small muted">{t('nom.criteriaHint')}</span></div>
          <span className="chip dark">{t('org.nom.max')} {num(max)}</span>
        </div>
        {d.criteria.map((c, i) => (
          <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }} key={i}>
            <input className="input s" style={{ flex: '1 1 130px' }} placeholder={t('nom.c.group')} aria-label={`${t('nom.c.group')} ${i + 1}`} value={c.group} onChange={(e) => setCriterion(i, { group: e.target.value })} />
            <input className="input s" style={{ flex: '2 1 180px' }} required placeholder={t('nom.c.name')} aria-label={`${t('nom.c.name')} ${i + 1}`} value={c.name} onChange={(e) => setCriterion(i, { name: e.target.value })} />
            <input className="input s" style={{ flex: '3 1 220px' }} placeholder={t('nom.c.hint')} aria-label={`${t('nom.c.hint')} ${i + 1}`} value={c.hint} onChange={(e) => setCriterion(i, { hint: e.target.value })} />
            <input className="input s num" style={{ flex: '0 0 84px' }} required inputMode="decimal" placeholder={t('nom.c.max')} aria-label={`${t('nom.c.max')} ${i + 1}`} value={c.maxPoints} onChange={(e) => setCriterion(i, { maxPoints: e.target.value })} />
            <button type="button" className="btn s" disabled={d.criteria.length === 1} aria-label={`${t('app.delete')} ${i + 1}`} onClick={() => setD({ ...d, criteria: d.criteria.filter((_, k) => k !== i) })}>×</button>
          </div>
        ))}
        <button type="button" className="btn s" style={{ alignSelf: 'flex-start' }} onClick={() => setD({ ...d, criteria: [...d.criteria, { ...emptyCriterion(), group: d.criteria.at(-1)?.group ?? '' }] })}>{t('nom.addCriterion')}</button>
        <div className="grid-2">
          <Field label={t('nom.penaltyMax')}>
            <input className="input" inputMode="decimal" value={d.penaltyMax} onChange={(e) => setD({ ...d, penaltyMax: e.target.value })} />
            <span className="xs muted">{t('nom.penaltyMaxHint')}</span>
          </Field>
          <Field label={t('nom.penaltyHint')} optional><input className="input" value={d.penaltyHint} onChange={(e) => setD({ ...d, penaltyHint: e.target.value })} /></Field>
        </div>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="col" style={{ gap: 4 }}><h3>{t('org.nom.angles')}</h3><span className="small muted">{t('nom.anglesHint')}</span></div>
        {d.angles.map((a, i) => (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} key={i}>
            <input className="input s" style={{ flex: '1 1 160px' }} placeholder={t('nom.a.name')} aria-label={`${t('nom.a.name')} ${i + 1}`} value={a.name} onChange={(e) => setAngle(i, { name: e.target.value })} />
            <input className="input s" style={{ flex: '2 1 240px' }} placeholder={t('nom.a.hint')} aria-label={`${t('nom.a.hint')} ${i + 1}`} value={a.hint} onChange={(e) => setAngle(i, { hint: e.target.value })} />
            <button type="button" className="btn s" aria-label={`${t('app.delete')} ${i + 1}`} onClick={() => setD({ ...d, angles: d.angles.filter((_, k) => k !== i) })}>×</button>
          </div>
        ))}
        <button type="button" className="btn s" style={{ alignSelf: 'flex-start' }} onClick={() => setD({ ...d, angles: [...d.angles, emptyAngle()] })}>{t('nom.addAngle')}</button>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="col" style={{ gap: 4 }}><h3>{t('org.nom.judges')}</h3><span className="small muted">{t('nom.judgesHint')}</span></div>
        {judges.length === 0 && <span className="small muted">{t('nom.judgesEmpty')}</span>}
        {judges.map((j) => (
          <label className="check" key={j.id}><input type="checkbox" checked={d.judgeIds.includes(j.id)} onChange={() => toggleJudge(j.id)} /><span>{j.name}</span></label>
        ))}
      </section>

      <ErrorNote text={error} />
      <div className="row" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy}>{t('app.save')}</button>
        <button type="button" className="btn" onClick={onCancel}>{t('app.cancel')}</button>
      </div>
    </form>
  );
}

// ---------- настройки ----------

const DIVISIONS: Division[] = ['junior', 'master', 'expert'];
const pad = (n: number) => String(n).padStart(2, '0');
/** Дата с сервера → значение поля «дата и время» в часовом поясе того, кто смотрит. */
const toInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromInput = (v: string) => (v ? new Date(v).toISOString() : null);

export function Settings({ champId, onChange }: { champId: string; onChange: () => void }) {
  const data = useData(() => api.get<SettingsData>(`/championships/${champId}/settings`), [champId]);
  if (!data.data) return data.error ? <ErrorNote text={data.error} /> : <Loading />;
  return <SettingsForm key={champId} champId={champId} initial={data.data} onSaved={onChange} />;
}

function SettingsForm({ champId, initial, onSaved }: { champId: string; initial: SettingsData; onSaved: () => void }) {
  const [f, setF] = useState({
    name: initial.name, about: initial.about ?? '', contact: initial.contact ?? '',
    submitUntil: toInput(initial.submitUntil), judgingUntil: toInput(initial.judgingUntil), announceAt: toInput(initial.announceAt),
    selfRegistration: initial.selfRegistration, tieRule: initial.tieRule, gp: String(initial.grandPrixMinContenders),
    thresholds: Object.fromEntries(DIVISIONS.map((d) => [d, initial.thresholds[d].map(String)])) as Record<Division, string[]>,
  });
  const [saved, setSaved] = useState(false);
  const { run, error, busy } = useAction();
  const locked = initial.stage === 'published';
  const change = (patch: Partial<typeof f>) => { setSaved(false); setF({ ...f, ...patch }); };
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api.patch(`/championships/${champId}/settings`, {
        name: f.name, about: f.about, contact: f.contact, selfRegistration: f.selfRegistration,
        submitUntil: fromInput(f.submitUntil), judgingUntil: fromInput(f.judgingUntil), announceAt: fromInput(f.announceAt),
        ...(locked ? {} : {
          tieRule: f.tieRule, grandPrixMinContenders: Number(f.gp),
          thresholds: Object.fromEntries(DIVISIONS.map((d) => [d, f.thresholds[d].map(toNumber)])),
        }),
      });
      setSaved(true);
      onSaved();
    });
  };
  return (
    <form className="stack" style={{ gap: 20, maxWidth: 860 }} onSubmit={save}>
      <section className="card stack" style={{ gap: 12 }}>
        <h3>{t('set.about')}</h3>
        <Field label={t('platform.new.name')}><input className="input" required value={f.name} onChange={(e) => change({ name: e.target.value })} /></Field>
        <Field label={t('set.aboutText')} optional><textarea className="input" value={f.about} onChange={(e) => change({ about: e.target.value })} /></Field>
        <Field label={t('set.contact')} optional>
          <input className="input" value={f.contact} onChange={(e) => change({ contact: e.target.value })} />
          <span className="xs muted">{t('set.contactHint')}</span>
        </Field>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="col" style={{ gap: 4 }}><h3>{t('set.dates')}</h3><span className="small muted">{t('set.datesHint')}</span></div>
        <div className="grid-3">
          <Field label={t('set.submitUntil')} optional><input className="input" type="datetime-local" value={f.submitUntil} onChange={(e) => change({ submitUntil: e.target.value })} /></Field>
          <Field label={t('set.judgingUntil')} optional><input className="input" type="datetime-local" value={f.judgingUntil} onChange={(e) => change({ judgingUntil: e.target.value })} /></Field>
          <Field label={t('set.announceAt')} optional><input className="input" type="datetime-local" value={f.announceAt} onChange={(e) => change({ announceAt: e.target.value })} /></Field>
        </div>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <h3>{t('set.registration')}</h3>
        <label className="check"><input type="checkbox" checked={f.selfRegistration} onChange={(e) => change({ selfRegistration: e.target.checked })} /><span>{t('set.selfRegistration')}</span></label>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="col" style={{ gap: 4 }}><h3>{t('set.rules')}</h3><span className="small muted">{locked ? t('set.rulesLocked') : t('set.rulesHint')}</span></div>
        <div className="table-wrap"><table className="table compact">
          <thead><tr><th>{t('org.people.division')}</th>{[1, 2, 3].map((p) => <th key={p}>{p} {t('set.placeFrom')}</th>)}</tr></thead>
          <tbody>{DIVISIONS.map((d) => (
            <tr key={d}>
              <td>{t(`division.${d}`)}</td>
              {[0, 1, 2].map((i) => (
                <td key={i}><input className="input s num" style={{ width: 84 }} inputMode="decimal" required disabled={locked} aria-label={`${t(`division.${d}`)}, ${i + 1}`}
                  value={f.thresholds[d][i]} onChange={(e) => change({ thresholds: { ...f.thresholds, [d]: f.thresholds[d].map((x, k) => (k === i ? e.target.value : x)) } })} /></td>
              ))}
            </tr>
          ))}</tbody>
        </table></div>
        <div className="grid-2">
          <Field label={t('set.tieRule')}>
            <select className="input" disabled={locked} value={f.tieRule} onChange={(e) => change({ tieRule: e.target.value as 'shift' | 'share' })}>
              <option value="shift">{t('set.tie.shift')}</option>
              <option value="share">{t('set.tie.share')}</option>
            </select>
          </Field>
          <Field label={t('set.gpMin')}>
            <input className="input" type="number" min={1} required disabled={locked} value={f.gp} onChange={(e) => change({ gp: e.target.value })} />
            <span className="xs muted">{t('set.gpMinHint')}</span>
          </Field>
        </div>
      </section>

      <section className="card pad-s row-between">
        <span className="small">{t('platform.plan')}: <b>{t(`plan.${initial.plan}`)}</b> · {t('platform.access')}: <b>{t(`access.${initial.accessStatus}`)}</b>{initial.accessUntil && ` · ${t('platform.until').toLowerCase()} ${initial.accessUntil.split('-').reverse().join('.')}`}</span>
        <span className="xs muted">{t('set.planHint')}</span>
      </section>

      <ErrorNote text={error} />
      <div className="row" style={{ gap: 12 }}>
        <button className="btn primary" disabled={busy}>{t('app.save')}</button>
        {saved && <span className="small muted" role="status">{t('judge.saved')}</span>}
      </div>
    </form>
  );
}
