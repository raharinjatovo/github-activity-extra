'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — PostgresDatabase
//
// Implémente la même interface que JsonFileDatabase, mais persiste
// dans un vrai serveur PostgreSQL via le driver `pg`.
//
// Interface publique (identique à JsonFileDatabase) :
//   saveActivity(username, events)          → upsert users + insert history
//   getLastActivity(username)               → SELECT users
//   getHistory({ limit, username })         → SELECT activity_history
//   getStats()                              → agrégats
//   getKnownUsers()                         → liste des usernames
//   clear()                                 → TRUNCATE (dev/test uniquement)
//   disconnect()                            → ferme le pool de connexions
//
// Connexion : variable d'environnement DATABASE_URL ou PGHOST/PGUSER/…
// Chargement paresseux : la connexion n'est ouverte qu'au premier appel.
// ══════════════════════════════════════════════════════════════════════

const { Pool } = require('pg');

class PostgresDatabase {
  #pool;

  /**
   * @param {object|string} [config]
   *   - string : DATABASE_URL (ex: 'postgresql://user:pass@localhost:5432/db')
   *   - object : config pg (host, port, user, password, database)
   *   - absent : pg lit les variables PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE
   */
  constructor(config) {
    if (typeof config === 'string') {
      this.#pool = new Pool({ connectionString: config });
    } else if (config && typeof config === 'object') {
      this.#pool = new Pool(config);
    } else {
      this.#pool = new Pool(); // lit les variables d'environnement PG*
    }

    // Logue les erreurs de pool inattendues (connexions mortes, etc.)
    this.#pool.on('error', (err) => {
      process.stderr.write(`[postgres] erreur pool inattendue: ${err.message}\n`);
    });
  }

  // ── CREATE / UPDATE ──────────────────────────────────────────────────────

  /**
   * Sauvegarde l'activité d'un utilisateur :
   *   - UPSERT dans `users` (met à jour si exists, sinon insère)
   *   - INSERT dans `activity_history` (log immuable)
   *
   * @param {string}   username
   * @param {object[]} events    — tableau d'événements GitHub bruts
   * @param {string}   [source]  — 'api' | 'cache' (défaut: 'api')
   * @returns {Promise<object>}  — l'enregistrement users
   */
  async saveActivity(username, events, source = 'api') {
    const count      = events.length;
    const eventTypes = this.#summarizeTypes(events);

    const { rows } = await this.#pool.query(
      `INSERT INTO users (username, count, event_types, saved_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (username) DO UPDATE
         SET count       = EXCLUDED.count,
             event_types = EXCLUDED.event_types,
             saved_at    = EXCLUDED.saved_at
       RETURNING *`,
      [username, count, JSON.stringify(eventTypes)]
    );

    await this.#pool.query(
      `INSERT INTO activity_history (username, count, event_types, source)
       VALUES ($1, $2, $3, $4)`,
      [username, count, JSON.stringify(eventTypes), source]
    );

    return rows[0];
  }

  // ── READ ─────────────────────────────────────────────────────────────────

  /**
   * Retourne la dernière activité connue pour un utilisateur.
   * @param {string} username
   * @returns {Promise<object|null>}
   */
  async getLastActivity(username) {
    const { rows } = await this.#pool.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );
    return rows[0] ?? null;
  }

  /**
   * Retourne l'historique des requêtes effectuées.
   * @param {object} opts
   * @param {number} opts.limit     Nombre max d'entrées (défaut : 20)
   * @param {string} opts.username  Filtre par utilisateur (optionnel)
   * @returns {Promise<object[]>}
   */
  async getHistory({ limit = 20, username = null } = {}) {
    if (username) {
      const { rows } = await this.#pool.query(
        `SELECT * FROM activity_history
         WHERE  username = $1
         ORDER  BY queried_at DESC
         LIMIT  $2`,
        [username, limit]
      );
      return rows;
    }

    const { rows } = await this.#pool.query(
      `SELECT * FROM activity_history
       ORDER  BY queried_at DESC
       LIMIT  $1`,
      [limit]
    );
    return rows;
  }

  /**
   * Retourne les statistiques globales de la BDD.
   * @returns {Promise<object>}
   */
  async getStats() {
    const { rows } = await this.#pool.query(`
      SELECT
        (SELECT COUNT(*)::int          FROM users)                                AS "totalUsers",
        (SELECT COUNT(*)::int          FROM activity_history)                     AS "totalQueries",
        (SELECT COALESCE(SUM(count),0) FROM users)::int                           AS "totalEvents",
        (SELECT COALESCE(ROUND(AVG(count),0),0) FROM users)::int                  AS "avgEvents"
    `);

    const { rows: top } = await this.#pool.query(`
      SELECT username, count
      FROM   users
      ORDER  BY count DESC
      LIMIT  5
    `);

    return { ...rows[0], topUsers: top };
  }

  /**
   * Retourne la liste de tous les utilisateurs connus.
   * @returns {Promise<string[]>}
   */
  async getKnownUsers() {
    const { rows } = await this.#pool.query(
      'SELECT username FROM users ORDER BY username'
    );
    return rows.map(r => r.username);
  }

  /**
   * Recherche des utilisateurs dont le username contient le terme.
   * @param {string} term
   * @returns {Promise<object[]>}
   */
  async searchUsers(term) {
    const { rows } = await this.#pool.query(
      `SELECT * FROM users WHERE username ILIKE $1 ORDER BY count DESC`,
      [`%${term}%`]
    );
    return rows;
  }

  /**
   * Retourne l'utilisateur le plus actif (le plus de fetches).
   * @returns {Promise<object|null>}
   */
  async getMostQueried() {
    const { rows } = await this.#pool.query(`
      SELECT   username, COUNT(*)::int AS queries
      FROM     activity_history
      GROUP BY username
      ORDER BY queries DESC
      LIMIT    1
    `);
    return rows[0] ?? null;
  }

  // ── DELETE ───────────────────────────────────────────────────────────────

  /**
   * Efface toutes les données — réservé au développement et aux tests.
   */
  async clear() {
    await this.#pool.query('TRUNCATE activity_history, users RESTART IDENTITY CASCADE');
  }

  // ── LIFECYCLE ────────────────────────────────────────────────────────────

  /**
   * Ferme proprement le pool de connexions.
   * À appeler à la fin du process (process.on('exit', ...)).
   */
  async disconnect() {
    await this.#pool.end();
  }

  // ── Private ──────────────────────────────────────────────────────────────

  #summarizeTypes(events) {
    const counts = {};
    for (const e of events) {
      if (e && e.type) counts[e.type] = (counts[e.type] ?? 0) + 1;
    }
    return counts;
  }
}

module.exports = PostgresDatabase;
