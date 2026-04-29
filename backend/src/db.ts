import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data/db.sqlite');

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Adiciona colunas novas sem recriar a tabela (migrações incrementais)
function addColumn(table: string, col: string, def: string) {
  try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`); } catch { /* já existe */ }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS meta (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    meta_key   TEXT NOT NULL UNIQUE,
    meta_value TEXT,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS courses (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    journey_id       TEXT UNIQUE,
    title            TEXT NOT NULL,
    slug             TEXT NOT NULL UNIQUE,
    thumbnail_url    TEXT,
    description      TEXT,
    is_certificable  INTEGER DEFAULT 0,
    content_type     TEXT,
    total_modules    INTEGER DEFAULT 0,
    created_at       TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id    INTEGER NOT NULL,
    rs_lesson_id TEXT NOT NULL UNIQUE,
    title        TEXT NOT NULL,
    slug         TEXT NOT NULL,
    type         TEXT NOT NULL,
    duration     INTEGER DEFAULT 0,
    order_index  INTEGER DEFAULT 0,
    module_title TEXT,
    module_slug  TEXT,
    group_title  TEXT,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS lesson_progress (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    lesson_id  INTEGER NOT NULL UNIQUE,
    completed  INTEGER DEFAULT 0,
    watched_at TEXT,
    FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
  );
`);

addColumn('courses', 'description',     'TEXT');
addColumn('courses', 'is_certificable', 'INTEGER DEFAULT 0');
addColumn('courses', 'content_type',    'TEXT');
addColumn('courses', 'total_modules',   'INTEGER DEFAULT 0');

export default db;
