import { Router, Request, Response } from 'express';
import db from '../db';
import { fetchCourse } from '../services/rocketseat';

const router = Router();

function extractJourneySlug(url: string): string | null {
  const match = url.match(/(?:^|app\.rocketseat\.com\.br)\/jornada\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/|$)/);
  return match ? match[1] : null;
}

function extractSalaSlug(url: string): string | null {
  const match = url.match(/\/sala\/([a-z0-9]+(?:-[a-z0-9]+)*)/);
  return match ? match[1] : null;
}

router.get('/', (_req: Request, res: Response) => {
  const courses = db.prepare(`
    SELECT
      c.id, c.title, c.slug, c.thumbnail_url, c.description,
      c.is_certificable, c.content_type, c.total_modules, c.created_at,
      COUNT(l.id) AS total_lessons,
      SUM(CASE WHEN lp.completed = 1 THEN 1 ELSE 0 END) AS completed_lessons,
      SUM(l.duration) AS total_duration
    FROM courses c
    LEFT JOIN lessons l ON l.course_id = c.id
    LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id
    GROUP BY c.id
    ORDER BY c.created_at DESC
  `).all();

  res.json(courses);
});

router.post('/', async (req: Request, res: Response) => {
  const { url } = req.body as { url?: string };
  if (!url) return res.status(400).json({ error: 'URL obrigatória' });

  const slug = extractJourneySlug(url);
  if (!slug) return res.status(400).json({ error: 'URL inválida. Esperado: https://app.rocketseat.com.br/jornada/{slug}/...' });

  const salaSlug = extractSalaSlug(url) ?? undefined;

  try {
    const courseData = await fetchCourse(slug, salaSlug);

    const insertCourse = db.prepare(`
      INSERT INTO courses (journey_id, title, slug, thumbnail_url, description, is_certificable, content_type, total_modules)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        title = excluded.title,
        thumbnail_url = excluded.thumbnail_url,
        description = excluded.description,
        is_certificable = excluded.is_certificable,
        content_type = excluded.content_type,
        total_modules = excluded.total_modules
    `);

    const insertLesson = db.prepare(`
      INSERT INTO lessons (course_id, rs_lesson_id, title, slug, type, duration, order_index, module_title, module_slug, group_title)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(rs_lesson_id) DO UPDATE SET
        title = excluded.title,
        order_index = excluded.order_index,
        module_title = excluded.module_title,
        module_slug = excluded.module_slug,
        group_title = excluded.group_title
    `);

    const insertProgress = db.prepare(`
      INSERT OR IGNORE INTO lesson_progress (lesson_id, completed) VALUES (?, 0)
    `);

    const transaction = db.transaction(() => {
      insertCourse.run(
        courseData.journey_id,
        courseData.title,
        courseData.slug,
        courseData.thumbnail_url,
        courseData.description,
        courseData.is_certificable ? 1 : 0,
        courseData.content_type,
        courseData.total_modules,
      );

      const course = db.prepare('SELECT id FROM courses WHERE slug = ?').get(courseData.slug) as { id: number };

      for (const lesson of courseData.lessons) {
        insertLesson.run(
          course.id, lesson.rs_lesson_id, lesson.title, lesson.slug,
          lesson.type, lesson.duration, lesson.order_index,
          lesson.module_title, lesson.module_slug, lesson.group_title,
        );
        const l = db.prepare('SELECT id FROM lessons WHERE rs_lesson_id = ?').get(lesson.rs_lesson_id) as { id: number };
        insertProgress.run(l.id);
      }

      return course.id;
    });

    const courseId = transaction();
    const saved = db.prepare(`
      SELECT c.*, COUNT(l.id) AS total_lessons, SUM(l.duration) AS total_duration
      FROM courses c LEFT JOIN lessons l ON l.course_id = c.id
      WHERE c.id = ? GROUP BY c.id
    `).get(courseId) as Record<string, unknown>;

    res.json({ ...saved, completed_lessons: 0 });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  res.json({ ok: true });
});

router.get('/:id/lessons', (req: Request, res: Response) => {
  const { id } = req.params;

  const lessons = db.prepare(`
    SELECT
      l.id, l.rs_lesson_id, l.title, l.slug, l.type, l.duration,
      l.order_index, l.module_title, l.module_slug, l.group_title,
      COALESCE(lp.completed, 0) AS completed,
      lp.watched_at
    FROM lessons l
    LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id
    WHERE l.course_id = ?
    ORDER BY l.order_index ASC
  `).all(id);

  const modules: Record<string, { title: string; slug: string; lessons: unknown[] }> = {};
  for (const lesson of lessons as Array<{ module_slug: string; module_title: string }>) {
    const key = lesson.module_slug ?? 'sem-modulo';
    if (!modules[key]) {
      modules[key] = { title: lesson.module_title ?? key, slug: key, lessons: [] };
    }
    modules[key].lessons.push(lesson);
  }

  res.json(Object.values(modules));
});

export default router;
