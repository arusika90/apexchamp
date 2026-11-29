// Кабинет участника: создать работу, загрузить фото по ракурсам, подать, увидеть оценки судей.
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { api, type MyEntry, type PublicInfo } from '../api';
import { num, t } from '../i18n';
import { ErrorNote, Field, Loading, Photo, useAction, useData } from '../ui';

export function ParticipantEntries() {
  const { champId = '' } = useParams();
  const info = useData(() => api.get<PublicInfo>(`/championships/${champId}/public`), [champId]);
  const entries = useData(() => api.get<MyEntry[]>(`/championships/${champId}/my-entries`), [champId]);
  const [nominationId, setNominationId] = useState('');
  const { run, error, busy } = useAction();
  if (!info.data || !entries.data) return info.error || entries.error ? <ErrorNote text={info.error || entries.error} /> : <Loading />;
  const open = info.data.stage === 'submission';
  const create = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await api.post(`/championships/${champId}/entries`, { nominationId: nominationId || info.data!.nominations[0]?.id }); await entries.reload(); });
  };
  return (
    <>
      <div className="page-head">
        <div className="col" style={{ gap: 8, alignItems: 'flex-start' }}><h1>{t('part.title')}</h1><span className="muted">{info.data.name} · {t(`stage.${info.data.stage}`)}</span></div>
      </div>
      {open ? (
        <form className="card row" style={{ gap: 12, alignItems: 'flex-end' }} onSubmit={create}>
          <Field label={t('part.nomination')}>
            <select className="input" value={nominationId} onChange={(e) => setNominationId(e.target.value)}>
              {info.data.nominations.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </Field>
          <button className="btn primary" disabled={busy}>{t('part.create')}</button>
          <ErrorNote text={error} />
        </form>
      ) : <p className="card pad-s small muted">{info.data.stage === 'setup' ? t('part.closed') : t('part.resultLater')}</p>}
      {entries.data.length === 0 && <div className="empty">{t('app.empty')}</div>}
      {entries.data.map((e) => <EntryCard key={e.id} entry={e} info={info.data!} onChange={entries.reload} />)}
    </>
  );
}

function EntryCard({ entry, info, onChange }: { entry: MyEntry; info: PublicInfo; onChange: () => Promise<void> }) {
  const nom = info.nominations.find((n) => n.id === entry.nominationId);
  const [consent, setConsent] = useState(false);
  const { run, error, busy } = useAction();
  if (!nom) return null;
  const editable = info.stage === 'submission' && entry.status === 'draft';
  const allPhotos = nom.angles.every((a) => entry.photos.some((p) => p.angleId === a.id));
  const upload = (angleId: string, file: File | undefined) => file && run(async () => { await api.upload(`/entries/${entry.id}/photos/${angleId}`, file); await onChange(); });
  const act = (path: string, body: unknown = {}) => run(async () => { await api.post(`/entries/${entry.id}/${path}`, body); await onChange(); });
  return (
    <section className="card stack" style={{ gap: 16 }}>
      <div className="row-between">
        <div className="col" style={{ gap: 4 }}><h3>{entry.code}</h3><span className="small muted">{nom.name} · {t(`division.${entry.division}`)}</span></div>
        <span className={`chip ${entry.status === 'submitted' ? 'ok' : ''}`}>{t(`part.status.${entry.status}`)}</span>
      </div>
      <div className="grid-3">
        {nom.angles.map((a) => {
          const photo = entry.photos.find((p) => p.angleId === a.id);
          return (
            <div key={a.id} className="col" style={{ gap: 6 }}>
              {photo ? <Photo fileId={photo.fileId} alt={a.name} /> : <div className="photo" />}
              <div className="row-between"><span className="small"><b>{a.name}</b></span>
                {editable && <label className="btn xs file-btn">{photo ? t('part.replace') : t('part.upload')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => upload(a.id, e.target.files?.[0])} /></label>}
              </div>
              {a.hint && <span className="xs muted">{a.hint}</span>}
            </div>
          );
        })}
      </div>
      {editable && (
        <div className="stack" style={{ gap: 10 }}>
          <label className="check small"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t('part.consent')}</label>
          <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={busy || !allPhotos || !consent} onClick={() => act('submit', { modelConsent: consent })}>{t('part.submit')}</button>
        </div>
      )}
      {info.stage === 'submission' && entry.status === 'submitted' && <button className="btn s" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => act('withdraw')}>{t('part.withdraw')}</button>}
      <ErrorNote text={error} />

      {(info.stage === 'judging' || info.stage === 'published') && entry.status === 'submitted' && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row-between">
            <h3>{t('part.result')}</h3>
            {entry.percent != null
              ? <span><b style={{ fontSize: 22 }}>{num(entry.percent)} %</b> <span className={`place p${entry.place && entry.place <= 3 ? entry.place : 0}`}>{entry.place ? entry.place : t('org.entries.noPlace')}</span></span>
              : <span className="small muted">{t('part.resultLater')}</span>}
          </div>
          <h3>{t('part.feedback')}</h3>
          {entry.judges.length === 0 && <p className="small muted">{t('part.noFeedback')}</p>}
          {entry.judges.map((j) => (
            <div key={j.label} className="card flat" style={{ padding: 14, background: 'var(--fill)' }}>
              <b className="small">{j.label}</b>
              <p className="small">{j.comment}</p>
              <span className="xs muted">{t('judge.total')}: {num(j.scores.reduce((a, s) => a + s.points, 0) - j.penalty)} / {num(nom.max)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
