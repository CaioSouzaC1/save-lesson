import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import Courses from './pages/Courses';
import CourseDetail from './pages/CourseDetail';
import Settings from './pages/Settings';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [hasAuth, setHasAuth] = useState(true);
  const location = useLocation();

  useEffect(() => {
    fetch('/api/meta')
      .then((r) => r.json())
      .then((data: { email?: string; bearer_token?: string }) => {
        setHasAuth(!!data.email);
      })
      .finally(() => setReady(true));
  }, [location.pathname]);

  if (!ready) return null;
  if (!hasAuth) return <Navigate to="/settings" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="layout">
        <nav className="sidebar">
          <div className="logo">📚 Save Lesson</div>
          <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>Cursos</NavLink>
          <NavLink to="/settings" className={({ isActive }) => (isActive ? 'active' : '')}>Configurações</NavLink>
        </nav>
        <main className="main">
          <Routes>
            <Route path="/" element={<RequireAuth><Courses /></RequireAuth>} />
            <Route path="/cursos/:id" element={<RequireAuth><CourseDetail /></RequireAuth>} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
