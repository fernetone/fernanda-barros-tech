CREATE TABLE IF NOT EXISTS leads (
 id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL,
 email TEXT NOT NULL, service TEXT NOT NULL, message TEXT NOT NULL,
 consent INTEGER NOT NULL CHECK(consent=1), status TEXT NOT NULL DEFAULT 'Novo',
 notification TEXT NOT NULL DEFAULT 'pendente'
);
CREATE TABLE IF NOT EXISTS metrics (
 day TEXT NOT NULL, event TEXT NOT NULL, solution TEXT NOT NULL,
 total INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,event,solution)
);
