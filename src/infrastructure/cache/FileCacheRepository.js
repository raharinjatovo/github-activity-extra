'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — FileCacheRepository
//
// Principe appris : fs en détail (learn/04-fs.js)
//
// Décorateur autour de GitHubActivityRepository :
// avant chaque requête API, vérifie si on a un résultat récent en cache.
// Si oui → sert le cache (économise un appel API + plus rapide).
// Si non → appelle l'API, puis sauvegarde la réponse sur disque.
//
// Pattern : Decorator + Repository
// TTL (time-to-live) par défaut : 5 minutes
// ══════════════════════════════════════════════════════════════════════

const fs   = require('node:fs/promises');
const path = require('node:path');
const os   = require('node:os');

const IActivityRepository = require('../../domain/ports/IActivityRepository');
const AppEventBus         = require('../events/AppEventBus');

const DEFAULT_TTL_MS  = 5 * 60 * 1000;                                   // 5 minutes
const DEFAULT_CACHE_DIR = path.join(os.homedir(), '.github-activity-cli', 'cache');

class FileCacheRepository extends IActivityRepository {
  #inner;   // le vrai repository (GitHubActivityRepository)
  #cacheDir;
  #ttlMs;
  #bus;

  /**
   * @param {IActivityRepository} innerRepository   Le repository à décorer
   * @param {object}              options
   * @param {string}              options.cacheDir  Dossier de cache (défaut : ~/.github-activity-cli/cache)
   * @param {number}              options.ttlMs     Durée de vie du cache en ms (défaut : 5min)
   */
  constructor(innerRepository, options = {}) {
    super();
    if (!(innerRepository instanceof IActivityRepository)) {
      throw new TypeError('[Cache] innerRepository must implement IActivityRepository.');
    }
    this.#inner    = innerRepository;
    this.#cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR;
    this.#ttlMs    = options.ttlMs    ?? DEFAULT_TTL_MS;
    this.#bus      = AppEventBus.getInstance();
  }

  /**
   * Port implementation — vérifie le cache, puis délègue si nécessaire.
   * @param {string} username
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  async getRecentActivity(username, limit) {
    const cacheFile = this.#cacheFilePath(username, limit);

    // ── Lecture du cache ──────────────────────────────────────────────
    const cached = await this.#readCache(cacheFile);
    if (cached) {
      this.#bus.emit(AppEventBus.Events.CACHE_HIT, { username, limit, age: cached.age });
      return cached.data;
    }

    // ── Cache miss → appel API ────────────────────────────────────────
    this.#bus.emit(AppEventBus.Events.CACHE_MISS, { username, limit });
    const data = await this.#inner.getRecentActivity(username, limit);

    // ── Sauvegarde en cache ───────────────────────────────────────────
    await this.#writeCache(cacheFile, data);
    this.#bus.emit(AppEventBus.Events.CACHE_SAVED, { username, limit, count: data.length });

    return data;
  }

  /**
   * Efface le cache d'un utilisateur (ou de tout le cache si pas d'username).
   * @param {string} [username]
   */
  async invalidate(username) {
    try {
      if (username) {
        // Supprime tous les fichiers cache de cet utilisateur
        const files = await fs.readdir(this.#cacheDir).catch(() => []);
        const toDelete = files.filter(f => f.startsWith(`${username}_`));
        await Promise.all(toDelete.map(f => fs.unlink(path.join(this.#cacheDir, f))));
      } else {
        await fs.rm(this.#cacheDir, { recursive: true, force: true });
      }
    } catch {
      // Cache déjà absent → pas grave
    }
  }

  // ── Private helpers ───────────────────────────────────────────────────

  #cacheFilePath(username, limit) {
    // Nom de fichier : "torvalds_30.json"
    const sanitized = username.replace(/[^a-zA-Z0-9-]/g, '_');
    return path.join(this.#cacheDir, `${sanitized}_${limit}.json`);
  }

  async #readCache(filePath) {
    try {
      const raw     = await fs.readFile(filePath, 'utf8');
      const entry   = JSON.parse(raw);
      const age     = Date.now() - entry.savedAt;

      if (age > this.#ttlMs) return null;  // expiré

      return { data: entry.data, age };
    } catch {
      return null; // fichier absent ou corrompu
    }
  }

  async #writeCache(filePath, data) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const entry = { savedAt: Date.now(), data };
    await fs.writeFile(filePath, JSON.stringify(entry), 'utf8');
  }
}

module.exports = FileCacheRepository;
