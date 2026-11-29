// Точка входа. Дизайн-система общая с демо: те же токены и компоненты из app/css.
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import '../../app/css/tokens.css';
import '../../app/css/app.css';
import { api, session, type Me } from './api';
import { Loading, Shell } from './ui';
import { Login, Verify } from './pages/Login';
import { Home } from './pages/Home';
import { Organizer } from './pages/Organizer';
import { JudgeList, JudgeSheet } from './pages/Judge';
import { ParticipantEntries } from './pages/Participant';
import { PublicResults } from './pages/Results';
import { Platform } from './pages/Platform';
import { Join } from './pages/Join';

function App() {
  // undefined — ещё не знаем, null — не вошёл
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const refresh = useCallback(() => {
    if (!session.get()) { setMe(null); return Promise.resolve(); }
    return api.get<Me>('/me').then(setMe).catch(() => { session.clear(); setMe(null); });
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const logout = () => { session.clear(); setMe(null); };

  if (me === undefined) return <Shell me={null} onLogout={logout}><Loading /></Shell>;
  return (
    <Shell me={me} onLogout={logout}>
      <Routes>
        <Route path="/login" element={me ? <Navigate to="/" /> : <Login />} />
        <Route path="/verify/:token" element={<Verify onDone={refresh} />} />
        <Route path="/results/:champId" element={<PublicResults />} />
        <Route path="/join/:champ" element={<Join me={me} />} />
        {me ? (
          <>
            <Route path="/" element={<Home me={me} />} />
            {me.platformAdmin && <Route path="/platform" element={<Platform />} />}
            <Route path="/c/:champId/organizer/*" element={<Organizer />} />
            <Route path="/c/:champId/judge" element={<JudgeList />} />
            <Route path="/c/:champId/judge/:entryId" element={<JudgeSheet />} />
            <Route path="/c/:champId/participant" element={<ParticipantEntries />} />
          </>
        ) : null}
        <Route path="*" element={<Navigate to={me ? '/' : '/login'} />} />
      </Routes>
    </Shell>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter><App /></HashRouter></StrictMode>);
