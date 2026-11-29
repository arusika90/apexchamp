// Кабинет владельца платформы: все чемпионаты, тариф и доступ, организаторы.
// Внутрь чемпионата (люди, работы, оценки) владелец отсюда не попадает — только то, что нужно для продажи доступа.
import { useState, type FormEvent } from 'react';
import { api, type AccessStatus, type Plan, type PlatformChampionship } from '../api';
import { t } from '../i18n';
import { ErrorNote, Field, Loading, useAction, useData } from '../ui';

const PLANS: Plan[] = ['trial', 'judging', 'full'];
const STATUSES: AccessStatus[] = ['draft', 'trial', 'active', 'paused', 'expired'];
const STATUS_CHIP: Record<AccessStatus, string> = { draft: '', trial: 'warn', active: 'ok', paused: 'danger', expired: 'danger' };

// Адрес чемпионата из названия: «Lash & Brow Cup 2027» → lash-brow-cup-2027, кириллица — латиницей.
const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};
export const slugify = (name: string) =>
  name.toLowerCase().replace(/[а-яё]/g, (ch) => TRANSLIT[ch] ?? '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function Platform() {
  const list = useData(() => api.get<PlatformChampionship[]>('/platform/championships'), []);
  if (!list.data) return list.error ? <ErrorNote text={list.error} /> : <Loading />;
  return (
    <>
      <div className="page-head"><h1>{t('platform.title')}</h1></div>
      <div className="two-col">
        <div className="main stack" style={{ gap: 16 }}>
          {list.data.length === 0 && <div className="empty">{t('platform.none')}</div>}
          {list.data.map((c) => <ChampionshipCard key={c.id} c={c} onChange={list.reload} />)}
        </div>
        <aside className="side"><NewChampionship onDone={list.reload} /></aside>
      </div>
    </>
  );
}

function NewChampionship({ onDone }: { onDone: () => Promise<void> }) {
  const empty = { name: '', slug: '', plan: 'judging' as Plan, organizerName: '', organizerEmail: '' };
  const [form, setForm] = useState(empty);
  const [slugTouched, setSlugTouched] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const { run, error, busy } = useAction();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setNote(null);
    run(async () => {
      const res = await api.post<{ invited: boolean }>('/platform/championships', {
        name: form.name, slug: form.slug, plan: form.plan, organizer: { name: form.organizerName, email: form.organizerEmail },
      });
      setNote(res.invited ? t('platform.new.invited') : t('invite.failed'));
      setForm(empty);
      setSlugTouched(false);
      await onDone();
    });
  };
  return (
    <form className="card stack" style={{ gap: 12 }} onSubmit={submit}>
      <h3>{t('platform.new.title')}</h3>
      <Field label={t('platform.new.name')}>
        <input className="input" required value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : slugify(e.target.value) })} />
      </Field>
      <Field label={t('platform.new.slug')}>
        <input className="input" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug}
          onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value.toLowerCase() }); }} />
        <span className="xs muted">{t('platform.new.slugHint')}</span>
      </Field>
      <Field label={t('platform.plan')}>
        <select className="input" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value as Plan })}>
          {PLANS.map((p) => <option key={p} value={p}>{t(`plan.${p}`)}</option>)}
        </select>
      </Field>
      <Field label={t('platform.new.organizerName')}>
        <input className="input" required value={form.organizerName} onChange={(e) => setForm({ ...form, organizerName: e.target.value })} />
      </Field>
      <Field label={t('platform.new.organizerEmail')}>
        <input className="input" type="email" required value={form.organizerEmail} onChange={(e) => setForm({ ...form, organizerEmail: e.target.value })} />
      </Field>
      <ErrorNote text={error} />
      {note && <p className="small muted" role="status">{note}</p>}
      <button className="btn primary" disabled={busy}>{t('platform.new.create')}</button>
    </form>
  );
}

function ChampionshipCard({ c, onChange }: { c: PlatformChampionship; onChange: () => Promise<void> }) {
  const { run, error, busy } = useAction();
  const [until, setUntil] = useState(c.accessUntil ?? '');
  const [adding, setAdding] = useState(false);
  const [person, setPerson] = useState({ name: '', email: '' });
  const [note, setNote] = useState<string | null>(null);
  const patch = (body: object) => run(async () => { await api.patch(`/platform/championships/${c.id}`, body); await onChange(); });
  const addOrganizer = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const res = await api.post<{ invited: boolean }>(`/platform/championships/${c.id}/organizers`, person);
      setNote(res.invited ? t('invite.sent') : t('invite.failed'));
      setPerson({ name: '', email: '' });
      setAdding(false);
      await onChange();
    });
  };
  const resend = (organizerId: string) => run(async () => {
    const res = await api.post<{ invited: boolean }>(`/platform/championships/${c.id}/organizers/${organizerId}/invite`);
    setNote(res.invited ? t('invite.sent') : t('invite.failed'));
  });
  return (
    <section className="card stack" style={{ gap: 14 }}>
      <div className="row-between">
        <div className="col" style={{ gap: 2 }}>
          <h3>{c.name}</h3>
          <span className="xs muted">{c.slug} · {t(`stage.${c.stage}`)}</span>
        </div>
        <span className={`chip ${STATUS_CHIP[c.accessStatus]}`}>{t(`access.${c.accessStatus}`)}</span>
      </div>
      <span className="small muted">
        {t('platform.count.judges')}: <b>{c.judges}</b> · {t('platform.count.participants')}: <b>{c.participants}</b> · {t('platform.count.entries')}: <b>{c.entries}</b>
      </span>
      <div className="row" style={{ alignItems: 'flex-end', gap: 12 }}>
        <Field label={t('platform.plan')}>
          <select className="input s" disabled={busy} value={c.plan} onChange={(e) => patch({ plan: e.target.value })}>
            {PLANS.map((p) => <option key={p} value={p}>{t(`plan.${p}`)}</option>)}
          </select>
        </Field>
        <Field label={t('platform.access')}>
          <select className="input s" disabled={busy} value={c.accessStatus} onChange={(e) => patch({ accessStatus: e.target.value })}>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`access.${s}`)}</option>)}
          </select>
        </Field>
        <Field label={t('platform.until')} optional>
          <input className="input s" type="date" disabled={busy} value={until} onChange={(e) => setUntil(e.target.value)}
            onBlur={() => { if (until !== (c.accessUntil ?? '')) patch({ accessUntil: until || null }); }} />
        </Field>
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <b className="small">{t('platform.organizers')}</b>
        {c.organizers.map((o) => (
          <div className="row-between" key={o.id}>
            <span className="small">{o.name} <span className="muted">· {o.email}</span></span>
            <span className="row" style={{ gap: 8 }}>
              <span className={`chip ${o.invite === 'confirmed' ? 'ok' : 'warn'}`}>{t(`invite.${o.invite}`)}</span>
              {o.invite === 'pending' && <button className="btn xs" disabled={busy} onClick={() => resend(o.id)}>{t('invite.resend')}</button>}
            </span>
          </div>
        ))}
        {adding ? (
          <form className="row" style={{ gap: 8, alignItems: 'flex-end' }} onSubmit={addOrganizer}>
            <Field label={t('org.people.name')}><input className="input s" required value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} /></Field>
            <Field label={t('org.people.email')}><input className="input s" type="email" required value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} /></Field>
            <button className="btn s primary" disabled={busy}>{t('app.add')}</button>
            <button className="btn s" type="button" onClick={() => setAdding(false)}>{t('app.cancel')}</button>
          </form>
        ) : (
          <button className="btn s" style={{ alignSelf: 'flex-start' }} onClick={() => setAdding(true)}>{t('platform.addOrganizer')}</button>
        )}
      </div>
      <ErrorNote text={error} />
      {note && <p className="small muted" role="status">{note}</p>}
    </section>
  );
}
