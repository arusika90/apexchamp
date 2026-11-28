// Кабинет судьи: список работ по номерам и ведомость. Имён участников здесь нет — сервер их не присылает.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Criterion, type JudgeEntry, type JudgeEntryRow } from '../api';
import { num, t } from '../i18n';
import { ErrorNote, Field, Loading, Photo, useAction, useData } from '../ui';

const CHIP = { none: '', draft: 'warn', submitted: 'ok', recused: '' } as const;

export function JudgeList() {
  const { champId = '' } = useParams();
  const list = useData(() => api.get<JudgeEntryRow[]>(`/championships/${champId}/judge/entries`), [champId]);
  if (!list.data) return list.error ? <ErrorNote text={list.error} /> : <Loading />;
  const done = list.data.filter((e) => e.sheet === 'submitted').length;
  return (
    <>
      <div className="page-head"><h1>{t('judge.title')}</h1><span className="chip">{done} / {list.data.length}</span></div>
      {list.data.length === 0 && <div className="empty">{t('judge.closed')}</div>}
      <div className="grid-3">
        {list.data.map((e) => (
          <Link key={e.id} className="card stack" style={{ gap: 8, color: 'var(--ink)' }} to={`/c/${champId}/judge/${e.id}`}>
            <div className="row-between"><h3>{e.code}</h3><span className={`chip ${CHIP[e.sheet]}`}>{t(`judge.sheet.${e.sheet}`)}</span></div>
            <span className="small muted">{e.nomination} · {t(`division.${e.division}`)}</span>
          </Link>
        ))}
      </div>
    </>
  );
}

/** Баллы выбираются кнопками: так удобнее с телефона и нельзя ввести больше максимума. */
function Points({ criterion, value, disabled, onPick }: { criterion: Criterion; value: number | undefined; disabled: boolean; onPick: (v: number) => void }) {
  const options = Array.from({ length: Math.floor(criterion.maxPoints) + 1 }, (_, i) => i);
  return (
    <div className="crit">
      <div className="crit-head">
        <div className="col" style={{ gap: 2 }}><span className="crit-name">{criterion.name}</span>{criterion.hint && <span className="xs muted">{criterion.hint}</span>}</div>
        <span className="crit-val">{value ?? '—'} / {num(criterion.maxPoints)}</span>
      </div>
      <div className="pills" role="radiogroup" aria-label={criterion.name}>
        {options.map((v) => (
          <button type="button" key={v} role="radio" aria-checked={value === v} className={`pill sm ${value === v ? 'on' : ''}`} disabled={disabled} onClick={() => onPick(v)}>{v}</button>
        ))}
      </div>
    </div>
  );
}

export function JudgeSheet() {
  const { champId = '', entryId = '' } = useParams();
  const navigate = useNavigate();
  const entry = useData(() => api.get<JudgeEntry>(`/judge/entries/${entryId}`), [entryId]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [penalty, setPenalty] = useState(0);
  const [comment, setComment] = useState('');
  const [saved, setSaved] = useState(false);
  const { run, error, busy } = useAction();

  // ведомость с сервера — в форму
  useEffect(() => {
    const s = entry.data?.sheet;
    setScores(s?.scores ?? {});
    setPenalty(s?.penalty ?? 0);
    setComment(s?.comment ?? '');
  }, [entry.data]);

  if (!entry.data) return entry.error ? <ErrorNote text={entry.error} /> : <Loading />;
  const e = entry.data;
  const nom = e.nomination;
  const status = e.sheet?.status ?? 'none';
  const recused = status === 'recused';
  const locked = !e.editable || recused;
  const total = nom.criteria.reduce((a, c) => a + (scores[c.id] ?? 0), 0) - penalty;
  const complete = nom.criteria.every((c) => scores[c.id] != null) && comment.trim().length > 0;
  const body = { scores, penalty, comment };
  const save = (submit: boolean) => run(async () => {
    await api[submit ? 'post' : 'put'](`/judge/entries/${e.id}/sheet${submit ? '/submit' : ''}`, body);
    setSaved(true);
    if (submit) navigate(`/c/${champId}/judge`); else await entry.reload();
  });
  const recuse = (on: boolean) => run(async () => { await api.post(`/judge/entries/${e.id}/recuse`, { recused: on }); await entry.reload(); });

  return (
    <>
      <div className="crumbs"><Link to={`/c/${champId}/judge`}>← {t('judge.title')}</Link></div>
      <div className="page-head">
        <div className="col" style={{ gap: 6 }}><h1>{t('judge.entry')} {e.code}</h1><span className="muted">{nom.name} · {t(`division.${e.division}`)}</span></div>
        <span className="chip">{t(`judge.sheet.${status}`)}</span>
      </div>
      <div className="two-col">
        <div className="main stack">
          <section className="card stack">
            <div className="grid-3">
              {nom.angles.map((a) => {
                const photo = e.photos.find((p) => p.angleId === a.id);
                return <figure key={a.id} className="col" style={{ gap: 6, margin: 0 }}>{photo ? <Photo fileId={photo.fileId} alt={a.name} /> : <div className="photo" title={t('judge.noPhoto')} />}<figcaption className="small muted">{a.name}</figcaption></figure>;
              })}
            </div>
          </section>
          <section className="card stack">
            {nom.criteria.map((c) => <Points key={c.id} criterion={c} value={scores[c.id]} disabled={locked} onPick={(v) => { setScores({ ...scores, [c.id]: v }); setSaved(false); }} />)}
            {nom.penaltyMax > 0 && (
              <Field label={`${t('judge.penalty')} · 0–${num(nom.penaltyMax)}${nom.penaltyHint ? ` · ${nom.penaltyHint}` : ''}`}>
                <input className="input num" type="number" min={0} max={nom.penaltyMax} step={1} disabled={locked} value={penalty} onChange={(ev) => { setPenalty(Number(ev.target.value)); setSaved(false); }} />
              </Field>
            )}
            <Field label={t('judge.comment')}>
              <textarea className="input" rows={4} disabled={locked} value={comment} onChange={(ev) => { setComment(ev.target.value); setSaved(false); }} />
              <span className="xs muted">{t('judge.commentHint')}</span>
            </Field>
          </section>
        </div>
        <aside className="side">
          <section className="card stack" style={{ gap: 12 }}>
            <div className="kpi"><span className="label">{t('judge.total')}</span><span className="value">{num(total)} / {num(nom.max)}</span></div>
            {!e.editable && <p className="small muted">{t('judge.locked')}</p>}
            {e.editable && !recused && (status === 'submitted'
              ? <button className="btn primary" disabled={busy || !complete} onClick={() => save(false)}>{t('judge.saveChanges')}</button>
              : <>
                <button className="btn primary" disabled={busy || !complete} onClick={() => save(true)}>{t('judge.submit')}</button>
                <button className="btn" disabled={busy} onClick={() => save(false)}>{t('judge.saveDraft')}</button>
              </>)}
            {e.editable && <button className="btn ghost s" disabled={busy} onClick={() => recuse(!recused)}>{recused ? t('judge.unrecuse') : t('judge.recuse')}</button>}
            {saved && !error && <span className="small" style={{ color: 'var(--ok)' }}>{t('judge.saved')}</span>}
            <ErrorNote text={error} />
          </section>
        </aside>
      </div>
    </>
  );
}
