// Первый экран после входа: чемпионаты, в которых у человека есть роль.
import { Link } from 'react-router-dom';
import type { Me } from '../api';
import { t } from '../i18n';

export function Home({ me }: { me: Me }) {
  return (
    <>
      {me.platformAdmin && (
        <section className="card dark row-between" style={{ marginBottom: 24, gap: 16 }}>
          <span>{t('home.platformLead')}</span>
          <Link className="btn primary" to="/platform">{t('home.platform')}</Link>
        </section>
      )}
      <div className="page-head"><h1>{t('home.title')}</h1></div>
      {me.championships.length === 0 && !me.platformAdmin && <div className="empty">{t('home.none')}</div>}
      <div className="grid-2">
        {me.championships.map((c) => (
          <section className="card stack" style={{ gap: 10 }} key={`${c.id}-${c.role}`}>
            <div className="row-between">
              <h3>{c.name}</h3>
              <span className="chip">{t(`stage.${c.stage}`)}</span>
            </div>
            <span className="small muted">{t(`role.${c.role}`)}</span>
            <Link className="btn primary" style={{ alignSelf: 'flex-start' }} to={`/c/${c.id}/${c.role}`}>{t('home.open')}</Link>
          </section>
        ))}
      </div>
    </>
  );
}
