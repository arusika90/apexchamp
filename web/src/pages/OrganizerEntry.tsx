// Работа глазами организатора: участник, фото, ведомости всех судей с именами, правка оценки, история правок, спец-призы.
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Judge, type Nomination, type OrgEntry, type OrgSheet, type SpecialPrize, type Stage } from '../api';
import { num, t } from '../i18n';
import { ErrorNote, Field, Loading, Photo, useAction, useData } from '../ui';

const toNumber = (s: string) => Number(String(s).replace(',', '.'));

export function OrganizerEntry({ stage }: { stage: Stage }) {
  const { champId = '', entryId = '' } = useParams();
  const base = `/championships/${champId}`;
  const entry = useData(() => api.get<OrgEntry>(`${base}/entries/${entryId}`), [entryId]);
  const nominations = useData(() => api.get<Nomination[]>(`${base}/nominations`), [champId]);
  const judges = useData(() => api.get<Judge[]>(`${base}/judges`), [champId]);
  const prizes = useData(() => api.get<SpecialPrize[]>(`${base}/special-prizes`), [champId]);
  const [editing, setEditing] = useState<string | null>(null);
  if (!entry.data || !nominations.data || !judges.data || !prizes.data) return entry.error ? <ErrorNote text={entry.error} /> : <Loading />;
  const e = entry.data;
  const nom = nominations.data.find((n) => n.id === e.nominationId)!;
  const sheets = e.sheets.filter((s) => s.status !== 'recused');
  const recused = e.sheets.filter((s) => s.status === 'recused');
  const total = (s: OrgSheet) => nom.criteria.reduce((a, c) => a + (s.scores[c.id] ?? 0), 0) - s.penalty;
  const canEdit = stage === 'judging';
  const editSheet = e.sheets.find((s) => s.id === editing);
  const history = e.sheets.flatMap((s) => s.changes.map((c) => ({ ...c, judge: s.judge })))
    .filter((c) => c.field !== 'status').sort((a, b) => a.at.localeCompare(b.at));
  const criterionName = (id: string | null) => nom.criteria.find((c) => c.id === id)?.name ?? '';

  return (
    <>
      <div className="crumbs"><Link to={`/c/${champId}/organizer/entries`}>← {t('org.tab.entries')}</Link></div>
      <div className="page-head">
        <div className="col" style={{ gap: 6 }}>
          <h2>{t('judge.entry')} {e.code}</h2>
          <span className="muted">{e.participant} · {nom.name} · {t(`division.${e.division}`)}</span>
        </div>
        <span className="chip">{t(`part.status.${e.status}`)}</span>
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

          <section className="card flat">
            <div style={{ padding: '18px 24px 6px' }} className="col"><h3>{t('entry.sheets')}</h3>{!canEdit && <span className="small muted">{t('entry.editOnlyJudging')}</span>}</div>
            {sheets.length === 0 ? <div className="empty">{t('entry.noSheets')}</div> : (
              <div className="table-wrap"><table className="table">
                <thead><tr><th>{t('nom.c.name')}</th>{sheets.map((s) => <th key={s.id}>{s.judge}{s.status === 'draft' && <div className="xs muted">{t('judge.sheet.draft')}</div>}</th>)}<th>{t('nom.c.max')}</th></tr></thead>
                <tbody>
                  {nom.criteria.map((c) => (
                    <tr key={c.id}><td className="small">{c.group ? `${c.group} · ` : ''}{c.name}</td>{sheets.map((s) => <td key={s.id}>{s.scores[c.id] == null ? '—' : num(s.scores[c.id])}</td>)}<td className="muted">{num(c.maxPoints)}</td></tr>
                  ))}
                  {nom.penaltyMax > 0 && <tr><td className="small">{t('judge.penalty')}</td>{sheets.map((s) => <td key={s.id}>{s.penalty ? `−${num(s.penalty)}` : '0'}</td>)}<td className="muted">{num(nom.penaltyMax)}</td></tr>}
                  <tr><td><b>{t('judge.total')}</b></td>{sheets.map((s) => <td key={s.id}><b>{num(total(s))}</b></td>)}<td className="muted">{num(nom.max)}</td></tr>
                  {canEdit && <tr><td />{sheets.map((s) => <td key={s.id}>{s.status === 'submitted' && <button className="btn xs" onClick={() => setEditing(s.id)}>{t('app.edit')}</button>}</td>)}<td /></tr>}
                </tbody>
              </table></div>
            )}
            {recused.length > 0 && <p className="small muted" style={{ padding: '0 24px 16px' }}>{t('entry.recused')}: {recused.map((s) => s.judge).join(', ')}</p>}
          </section>

          {editSheet && <SheetEditor key={editSheet.id} base={base} sheet={editSheet} nom={nom} onCancel={() => setEditing(null)} onSaved={async () => { setEditing(null); await entry.reload(); }} />}

          <section className="card stack" style={{ gap: 12 }}>
            <h3>{t('entry.comments')}</h3>
            {sheets.filter((s) => s.comment).map((s) => <div key={s.id} className="col" style={{ gap: 2 }}><b className="small">{s.judge}</b><span>{s.comment}</span></div>)}
            {!sheets.some((s) => s.comment) && <span className="small muted">{t('entry.noComments')}</span>}
          </section>

          {history.length > 0 && (
            <section className="card stack" style={{ gap: 8 }}>
              <div className="col" style={{ gap: 4 }}><h3>{t('entry.history')}</h3><span className="small muted">{t('entry.historyHint')}</span></div>
              {history.map((c, i) => (
                <span className="small" key={i}>
                  <span className="muted">{new Date(c.at).toLocaleString('ru')} · {c.by} → {c.judge}:</span>{' '}
                  {c.field === 'points' ? criterionName(c.criterionId) : c.field === 'penalty' ? t('judge.penalty') : t('entry.comment')}
                  {c.field === 'comment' ? '' : <> <b>{c.from ?? '—'} → {c.to ?? '—'}</b></>}
                </span>
              ))}
            </section>
          )}
        </div>
        <aside className="side">
          <Prizes base={base} entry={e} judges={judges.data} prizes={prizes.data.filter((p) => p.code === e.code)} onChange={prizes.reload} />
        </aside>
      </div>
    </>
  );
}

function SheetEditor({ base, sheet, nom, onCancel, onSaved }: { base: string; sheet: OrgSheet; nom: Nomination; onCancel: () => void; onSaved: () => Promise<void> }) {
  const [scores, setScores] = useState<Record<string, string>>(Object.fromEntries(nom.criteria.map((c) => [c.id, String(sheet.scores[c.id] ?? '')])));
  const [penalty, setPenalty] = useState(String(sheet.penalty));
  const [comment, setComment] = useState(sheet.comment ?? '');
  const { run, error, busy } = useAction();
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api.patch(`${base}/sheets/${sheet.id}`, {
        scores: Object.fromEntries(Object.entries(scores).map(([id, v]) => [id, toNumber(v)])), penalty: toNumber(penalty) || 0, comment,
      });
      await onSaved();
    });
  };
  return (
    <form className="card stack" style={{ gap: 12 }} onSubmit={save}>
      <div className="col" style={{ gap: 4 }}><h3>{t('entry.editTitle')}: {sheet.judge}</h3><span className="small muted">{t('entry.editHint')}</span></div>
      <div className="grid-2">
        {nom.criteria.map((c) => (
          <Field key={c.id} label={`${c.name} · 0–${num(c.maxPoints)}`}>
            <input className="input num" inputMode="decimal" required value={scores[c.id]} onChange={(ev) => setScores({ ...scores, [c.id]: ev.target.value })} />
          </Field>
        ))}
        {nom.penaltyMax > 0 && <Field label={`${t('judge.penalty')} · 0–${num(nom.penaltyMax)}`}><input className="input num" inputMode="decimal" value={penalty} onChange={(ev) => setPenalty(ev.target.value)} /></Field>}
      </div>
      <Field label={t('judge.comment')}><textarea className="input" rows={3} required value={comment} onChange={(ev) => setComment(ev.target.value)} /></Field>
      <ErrorNote text={error} />
      <div className="row" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy}>{t('app.save')}</button>
        <button type="button" className="btn" onClick={onCancel}>{t('app.cancel')}</button>
      </div>
    </form>
  );
}

function Prizes({ base, entry, judges, prizes, onChange }: { base: string; entry: OrgEntry; judges: Judge[]; prizes: SpecialPrize[]; onChange: () => Promise<void> }) {
  const [judgeId, setJudgeId] = useState('');
  const [title, setTitle] = useState('');
  const { run, error, busy } = useAction();
  const add = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await api.post(`${base}/special-prizes`, { entryId: entry.id, judgeId: judgeId || undefined, title }); setTitle(''); await onChange(); });
  };
  const remove = (id: string) => run(async () => { await api.del(`${base}/special-prizes/${id}`); await onChange(); });
  return (
    <form className="card stack" style={{ gap: 12 }} onSubmit={add}>
      <div className="col" style={{ gap: 4 }}><h3>{t('prize.title')}</h3><span className="small muted">{t('prize.hint')}</span></div>
      {prizes.map((p) => (
        <div className="row-between" key={p.id}>
          <span className="small"><b>{p.title || t('prize.untitled')}</b><br /><span className="muted">{p.from ?? t('prize.fromOrganizer')}</span></span>
          <button type="button" className="btn xs" disabled={busy} onClick={() => remove(p.id)}>{t('app.delete')}</button>
        </div>
      ))}
      <Field label={t('prize.name')}><input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label={t('prize.from')}>
        <select className="input" value={judgeId} onChange={(e) => setJudgeId(e.target.value)}>
          <option value="">{t('prize.fromOrganizer')}</option>
          {judges.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
        </select>
      </Field>
      <ErrorNote text={error} />
      <button className="btn primary" disabled={busy}>{t('prize.add')}</button>
    </form>
  );
}
