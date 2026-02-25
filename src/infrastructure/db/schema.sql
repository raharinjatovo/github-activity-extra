-- ══════════════════════════════════════════════════════════════════════
-- SCHEMA PostgreSQL — github-activity-cli
-- ══════════════════════════════════════════════════════════════════════
--
-- 2 tables :
--   users            → dernière activité connue par utilisateur (UPSERT)
--   activity_history → log append-only de toutes les requêtes effectuées
--
-- Lancer : node scripts/migrate.js
-- ══════════════════════════════════════════════════════════════════════

-- ── Table 1 : users ────────────────────────────────────────────────────
-- Une ligne par utilisateur GitHub.
-- Mise à jour à chaque fetch (UPSERT ON CONFLICT).
CREATE TABLE IF NOT EXISTS users (
  username     TEXT        PRIMARY KEY,
  count        INTEGER     NOT NULL DEFAULT 0,
  event_types  JSONB,                           -- { "PushEvent": 5, "WatchEvent": 2, ... }
  saved_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Table 2 : activity_history ─────────────────────────────────────────
-- Une ligne par appel CLI (append-only — jamais modifié, jamais supprimé).
-- Permet de rejouer l'historique complet et de calculer des statistiques.
CREATE TABLE IF NOT EXISTS activity_history (
  id           SERIAL      PRIMARY KEY,
  username     TEXT        NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  count        INTEGER     NOT NULL DEFAULT 0,
  event_types  JSONB,
  source       TEXT        NOT NULL DEFAULT 'api',  -- 'api' | 'cache'
  queried_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Index ──────────────────────────────────────────────────────────────
-- Accélère les recherches par utilisateur et par date dans l'historique
CREATE INDEX IF NOT EXISTS idx_history_username ON activity_history(username);
CREATE INDEX IF NOT EXISTS idx_history_queried_at ON activity_history(queried_at DESC);
