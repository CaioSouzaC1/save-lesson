import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from '../lib/swal';

interface Course {
  id: number;
  title: string;
  slug: string;
  thumbnail_url: string | null;
  description: string | null;
  is_certificable: number;
  content_type: string | null;
  total_modules: number;
  total_lessons: number;
  completed_lessons: number;
  total_duration: number;
  created_at: string;
}

function formatDuration(seconds: number) {
  if (!seconds) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m > 0 ? `${m}min` : ''}`.trim();
  return `${m}min`;
}

export default function Courses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const navigate = useNavigate();

  function loadCourses() {
    setFetching(true);
    fetch('/api/courses')
      .then((r) => r.json())
      .then((data: Course[]) => setCourses(data))
      .finally(() => setFetching(false));
  }

  useEffect(() => { loadCourses(); }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);

    const res = await fetch('/api/courses', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: url.trim() }),
    });

    const data = (await res.json()) as Course & { error?: string };
    setLoading(false);

    if (data.error) {
      Swal.fire({ icon: 'error', title: 'Erro ao adicionar', text: data.error, confirmButtonText: 'Ok' });
    } else {
      setUrl('');
      loadCourses();
    }
  }

  async function handleDelete(e: React.MouseEvent, id: number) {
    e.stopPropagation();
    const result = await Swal.fire({
      icon: 'warning',
      title: 'Remover curso?',
      text: 'Isso removerá o curso e todas as suas aulas permanentemente.',
      showCancelButton: true,
      confirmButtonText: 'Remover',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#e53e3e',
    });
    if (!result.isConfirmed) return;
    await fetch(`/api/courses/${id}`, { method: 'DELETE' });
    loadCourses();
  }

  return (
    <div>
      <h1 className="page-title">Cursos</h1>

      <form className="add-form" onSubmit={handleAdd}>
        <input
          type="url"
          placeholder="https://app.rocketseat.com.br/jornada/nome-do-curso/..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Carregando...' : 'Adicionar'}
        </button>
      </form>

      {fetching ? (
        <div className="loading">Carregando cursos...</div>
      ) : courses.length === 0 ? (
        <div className="empty">
          <strong>Nenhum curso ainda</strong>
          <p>Cole a URL de uma aula da Rocketseat acima para começar.</p>
        </div>
      ) : (
        <div className="course-grid">
          {courses.map((c) => {
            const pct = c.total_lessons > 0 ? Math.round((c.completed_lessons / c.total_lessons) * 100) : 0;
            const duration = formatDuration(c.total_duration);
            return (
              <div key={c.id} className="course-card" onClick={() => navigate(`/cursos/${c.id}`)}>
                <button className="delete-btn" onClick={(e) => handleDelete(e, c.id)} title="Remover">✕</button>

                <div className="course-card-header">
                  {c.thumbnail_url ? (
                    <img className="course-icon" src={c.thumbnail_url} alt="" />
                  ) : (
                    <div className="course-icon course-icon-placeholder">📚</div>
                  )}
                  <div className="course-badges">
                    {c.is_certificable ? <span className="badge badge-cert">Certificado</span> : null}
                    {c.content_type ? <span className="badge badge-type">{c.content_type}</span> : null}
                  </div>
                </div>

                <div className="course-title">{c.title}</div>

                {c.description && (
                  <p className="course-description">{c.description}</p>
                )}

                <div className="course-meta-row">
                  <span>{c.total_lessons} aulas</span>
                  {c.total_modules > 0 && <span>{c.total_modules} módulos</span>}
                  {duration && <span>{duration}</span>}
                </div>

                <div className="course-progress-label">
                  <span>{c.completed_lessons}/{c.total_lessons} concluídas</span>
                  <span className="course-pct">{pct}%</span>
                </div>
                <div className="progress-bar">
                  <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
