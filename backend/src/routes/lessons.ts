import { Router, Request, Response } from 'express';
import db from '../db';

const router = Router();

router.put('/bulk', (req: Request, res: Response) => {
  const { ids, completed } = req.body as { ids?: number[]; completed?: number };
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'ids obrigatório' });
  const newCompleted = completed ? 1 : 0;
  const watchedAt = newCompleted ? new Date().toISOString() : null;

  const update = db.prepare('UPDATE lesson_progress SET completed = ?, watched_at = ? WHERE lesson_id = ?');
  const tx = db.transaction(() => { for (const id of ids) update.run(newCompleted, watchedAt, id); });
  tx();

  res.json({ completed: newCompleted, watched_at: watchedAt, updated: ids.length });
});

router.put('/:id/toggle', (req: Request, res: Response) => {
  const { id } = req.params;

  const current = db.prepare('SELECT completed FROM lesson_progress WHERE lesson_id = ?').get(id) as { completed: number } | undefined;
  if (!current) return res.status(404).json({ error: 'Aula não encontrada' });

  const newCompleted = current.completed ? 0 : 1;
  const watchedAt = newCompleted ? new Date().toISOString() : null;

  db.prepare('UPDATE lesson_progress SET completed = ?, watched_at = ? WHERE lesson_id = ?').run(newCompleted, watchedAt, id);

  res.json({ completed: newCompleted, watched_at: watchedAt });
});

export default router;
