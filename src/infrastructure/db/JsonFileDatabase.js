'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — JsonFileDatabase
//
// Principe appris : Vraie base de données (learn/06-database.js)
//
// Implémente le Repository Pattern avec persistance sur disque.
// Sauvegarde l'historique de toutes les requêtes GitHub effectuées.
//
// Pour migrer vers MongoDB demain :
//   1. Créer MongoActivityHistoryDB qui expose la même API
//   2. Changer UNE ligne dans config/container.js
//   3. Zéro autre changement (Clean Architecture)
//
// Stockage : ~/.github-activity-cli/history.json
// ══════════════════════════════════════════════════════════════════════

const fs   = require('node:fs/promises');
const path = require('node:path');
const os   = require('node:os');

const DEFAULT_DB_PATH = path.join(os.homedir(), '.github-activity-cli', 'history.json');

class JsonFileDatabase {
  #filePath;
  #data;          // cache mémoire — évite de lire le fichier à chaque appel

  constructor(filePath = DEFAULT_DB_PATH) {
    this.#filePath = filePath;
    this.#data     = null;  // lazy: chargé au premier accès
  }

  // ── CREATE ──────────────────────────────────────────────────────────────

  /**
   * Enregistre une activité récupérée pour un utilisateur.
   * @param {string}   username
   * @param {object[]} events
   * @returns {Promise<object>} L'enregistrement sauvegardé
   */
  async saveActivity(username, events) {
    await this.#load();

    const record = {
      id        : `${username}_${Date.now()}`,
      username,
      count     : events.length,
      savedAt   : new Date().toISOString(),
      eventTypes: this.#summarizeTypes(events),
    };

    // Stocke la dernière activité par utilisateur (upsert)
    this.#data.users[username] = record;

    // Ajoute à l'historique complet (append only — log de toutes les requêtes)
    this.#data.history.unshift(record);     // plus récent en tête
    if (this.#data.history.length > 1000) { // limite à 1000 entrées
      this.#data.history.pop();
    }

    await this.#persist();
    return record;
  }

  // ── READ ─────────────────────────────────────────────────────────────────

  /**
   * Récupère la dernière activité connue pour un utilisateur.
   * @param {string} username
   * @returns {Promise<object|null>}
   */
  async getLastActivity(username) {
    await this.#load();
    return this.#data.users[username] ?? null;
  }

  /**
   * Retourne l'historique de toutes les requêtes effectuées.
   * @param {object} options
   * @param {number} options.limit     Nombre max d'entrées (défaut : 20)
   * @param {string} options.username  Filtre par utilisateur (optionnel)
   * @returns {Promise<object[]>}
   */
  async getHistory({ limit = 20, username = null } = {}) {
    await this.#load();
    let entries = this.#data.history;
    if (username) entries = entries.filter(e => e.username === username);
    return entries.slice(0, limit);
  }

  /**
   * Retourne les statistiques globales.
   * @returns {Promise<object>}
   */
  async getStats() {
    await this.#load();
    const users   = Object.values(this.#data.users);
    const history = this.#data.history;

    const topUsers = [...users]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map(u => ({ username: u.username, count: u.count }));

    return {
      totalUsers    : users.length,
      totalQueries  : history.length,
      totalEvents   : users.reduce((s, u) => s + u.count, 0),
      topUsers,
    };
  }

  /**
   * Retourne tous les utilisateurs connus.
   * @returns {Promise<string[]>}
   */
  async getKnownUsers() {
    await this.#load();
    return Object.keys(this.#data.users);
  }

  // ── DELETE ────────────────────────────────────────────────────────────────

  /**
   * Efface toutes les données (utile en développement / tests).
   */
  async clear() {
    this.#data = this.#empty();
    await this.#persist();
  }

  // ── Private ──────────────────────────────────────────────────────────────

  async #load() {
    if (this.#data !== null) return;  // déjà en mémoire (cache local)
    try {
      const raw      = await fs.readFile(this.#filePath, 'utf8');
      this.#data     = JSON.parse(raw);
      // Migration : assure la présence des nouvelles clés si le fichier est ancien
      this.#data.users   ??= {};
      this.#data.history ??= [];
    } catch {
      this.#data = this.#empty();  // fichier absent → structure vide
    }
  }

  async #persist() {
    await fs.mkdir(path.dirname(this.#filePath), { recursive: true });
    await fs.writeFile(this.#filePath, JSON.stringify(this.#data, null, 2), 'utf8');
  }

  #empty() {
    return { users: {}, history: [] };
  }

  #summarizeTypes(events) {
    const counts = {};
    for (const e of events) {
      counts[e.type] = (counts[e.type] ?? 0) + 1;
    }
    return counts;
  }
}

module.exports = JsonFileDatabase;
