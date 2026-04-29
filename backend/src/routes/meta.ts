import { Router, Request, Response } from 'express';
import db from '../db';
import { validateOrRefreshToken } from '../services/rocketseat';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  const rows = db.prepare('SELECT meta_key, meta_value FROM meta').all() as { meta_key: string; meta_value: string }[];
  const result: Record<string, string> = {};
  for (const row of rows) {
    result[row.meta_key] = row.meta_key === 'password' ? '••••••••' : row.meta_value;
  }
  res.json(result);
});

router.post('/', async (req: Request, res: Response) => {
  const body = req.body as Record<string, string>;

  const upsert = db.prepare(`
    INSERT INTO meta (meta_key, meta_value, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value, updated_at = CURRENT_TIMESTAMP
  `);

  const upsertMany = db.transaction((entries: [string, string][]) => {
    for (const [key, value] of entries) {
      upsert.run(key, value);
    }
  });

  upsertMany(Object.entries(body));

  // If credentials were updated, try to login immediately
  if (body.email || body.password) {
    const email = (db.prepare('SELECT meta_value FROM meta WHERE meta_key = ?').get('email') as { meta_value: string } | undefined)?.meta_value;
    const password = (db.prepare('SELECT meta_value FROM meta WHERE meta_key = ?').get('password') as { meta_value: string } | undefined)?.meta_value;

    if (email && password) {
      try {
        await validateOrRefreshToken(email, password, null);
        return res.json({ ok: true, message: 'Credenciais salvas e token renovado com sucesso.' });
      } catch (err) {
        return res.status(400).json({ ok: false, message: `Credenciais salvas, mas login falhou: ${(err as Error).message}` });
      }
    }
  }

  res.json({ ok: true });
});

export default router;
