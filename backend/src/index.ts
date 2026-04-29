import express from 'express';
import cors from 'cors';
import path from 'path';
import db from './db';
import { validateOrRefreshToken } from './services/rocketseat';
import metaRouter from './routes/meta';
import coursesRouter from './routes/courses';
import lessonsRouter from './routes/lessons';

const PORT = Number(process.env.PORT) || 31337;

async function startup() {
  const email = (db.prepare('SELECT meta_value FROM meta WHERE meta_key = ?').get('email') as { meta_value: string } | undefined)?.meta_value;
  const password = (db.prepare('SELECT meta_value FROM meta WHERE meta_key = ?').get('password') as { meta_value: string } | undefined)?.meta_value;
  const token = (db.prepare('SELECT meta_value FROM meta WHERE meta_key = ?').get('bearer_token') as { meta_value: string } | undefined)?.meta_value;

  if (email && password) {
    await validateOrRefreshToken(email, password, token ?? null);
  }
}

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/meta', metaRouter);
app.use('/api/courses', coursesRouter);
app.use('/api/lessons', lessonsRouter);

const staticPath = path.join(__dirname, '../public');
app.use(express.static(staticPath));
app.get('*', (_req, res) => {
  res.sendFile(path.join(staticPath, 'index.html'));
});

startup()
  .catch((err) => console.error('[startup] token refresh failed:', err))
  .finally(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[server] listening on http://0.0.0.0:${PORT}`);
    });
  });
