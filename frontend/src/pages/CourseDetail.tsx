import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

interface Lesson {
  id: number;
  title: string;
  slug: string;
  type: string;
  duration: number;
  completed: number;
  watched_at: string | null;
  order_index: number;
}

interface Module {
  title: string;
  slug: string;
  lessons: Lesson[];
}

export default function CourseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModules, setOpenModules] = useState<Set<string>>(new Set());
  const [activePopover, setActivePopover] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  function load() {
    fetch(`/api/courses/${id}/lessons`)
      .then((r) => r.json())
      .then((data: Module[]) => {
        setModules(data);
        const open = new Set<string>();
        for (const mod of data) {
          const allDone = mod.lessons.length > 0 && mod.lessons.every((l) => l.completed);
          if (!allDone) open.add(mod.slug);
        }
        setOpenModules(open);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [id]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setActivePopover(null);
      }
    }
    if (activePopover) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [activePopover]);

  function toggleModule(slug: string) {
    setOpenModules((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  async function toggleLesson(lessonId: number) {
    const res = await fetch(`/api/lessons/${lessonId}/toggle`, { method: 'PUT' });
    const data = (await res.json()) as { completed: number; watched_at: string | null };
    setModules((prev) =>
      prev.map((m) => ({
        ...m,
        lessons: m.lessons.map((l) =>
          l.id === lessonId ? { ...l, completed: data.completed, watched_at: data.watched_at } : l
        ),
      }))
    );
  }

  async function bulkToggleModule(mod: Module, completed: number) {
    setActivePopover(null);
    const ids = mod.lessons.map((l) => l.id);
    const res = await fetch('/api/lessons/bulk', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids, completed }),
    });
    const data = (await res.json()) as { completed: number; watched_at: string | null };
    setModules((prev) =>
      prev.map((m) =>
        m.slug === mod.slug
          ? { ...m, lessons: m.lessons.map((l) => ({ ...l, completed: data.completed, watched_at: data.watched_at })) }
          : m
      )
    );
    // Fecha o módulo se marcou todos como concluídos
    if (completed) {
      setOpenModules((prev) => {
        const next = new Set(prev);
        next.delete(mod.slug);
        return next;
      });
    }
  }

  function formatDuration(s: number) {
    if (!s) return '';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}min`;
    return `${Math.floor(m / 60)}h${m % 60 > 0 ? ` ${m % 60}min` : ''}`;
  }

  function formatDate(iso: string | null) {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function moduleCompletedAt(mod: Module): string | null {
    const dates = mod.lessons
      .filter((l) => l.completed && l.watched_at)
      .map((l) => l.watched_at as string);
    if (dates.length === 0) return null;
    return dates.reduce((latest, d) => (d > latest ? d : latest));
  }

  const totalLessons = modules.reduce((s, m) => s + m.lessons.length, 0);
  const completedLessons = modules.reduce((s, m) => s + m.lessons.filter((l) => l.completed).length, 0);
  const pct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  return (
    <div>
      <button className="back-link" onClick={() => navigate('/')}>← Voltar</button>

      {loading ? (
        <div className="loading">Carregando aulas...</div>
      ) : (
        <>
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>{completedLessons} / {totalLessons} aulas</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{pct}%</span>
            </div>
            <div className="progress-bar">
              <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {modules.map((mod) => {
            const allDone = mod.lessons.length > 0 && mod.lessons.every((l) => l.completed);
            const isOpen = openModules.has(mod.slug);
            const finishedAt = allDone ? moduleCompletedAt(mod) : null;
            const isPopoverOpen = activePopover === mod.slug;

            return (
              <div key={mod.slug} className="module-section">
                <div className="module-title module-title-accordion">
                  <span
                    className="module-chevron"
                    style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}
                    onClick={() => toggleModule(mod.slug)}
                  >
                    <span style={{ opacity: 0.6, fontSize: 11 }}>{isOpen ? '▾' : '▸'}</span>
                    <span>{mod.title}</span>
                  </span>

                  {allDone && (
                    <span className="module-done-label">
                      ✓ Finalizado{finishedAt ? ` em ${formatDate(finishedAt)}` : ''}
                    </span>
                  )}

                  <div className="module-menu-wrap" ref={isPopoverOpen ? popoverRef : null}>
                    <button
                      className="module-menu-btn"
                      onClick={(e) => { e.stopPropagation(); setActivePopover(isPopoverOpen ? null : mod.slug); }}
                      title="Opções"
                    >
                      ···
                    </button>
                    {isPopoverOpen && (
                      <div className="module-popover">
                        {allDone ? (
                          <button onClick={() => bulkToggleModule(mod, 0)}>Desmarcar todos</button>
                        ) : (
                          <button onClick={() => bulkToggleModule(mod, 1)}>Marcar todos</button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {isOpen && mod.lessons.map((lesson) => (
                  <div key={lesson.id} className="lesson-item" onClick={() => toggleLesson(lesson.id)}>
                    <div className={`lesson-check ${lesson.completed ? 'done' : ''}`} />
                    <div className="lesson-info">
                      <div className={`lesson-title ${lesson.completed ? 'done' : ''}`}>{lesson.title}</div>
                      {!!lesson.completed && lesson.watched_at && (
                        <div className="lesson-meta">Assistida em {formatDate(lesson.watched_at)}</div>
                      )}
                      {!lesson.completed && lesson.duration > 0 && (
                        <div className="lesson-meta">{formatDuration(lesson.duration)}</div>
                      )}
                    </div>
                    <span className="lesson-type">{lesson.type}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
