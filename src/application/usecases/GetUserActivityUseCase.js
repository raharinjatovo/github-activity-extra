'use strict';

// ══════════════════════════════════════════════════════════════════════
// APPLICATION — Use Case: GetUserActivityUseCase
//
// A Use Case orchestrates application logic.
// It does not know WHERE data comes from (port/infrastructure)
// or WHERE it goes (presentation).
// It only uses the ports (interfaces) defined in the domain.
//
// Clean Architecture rule: this layer depends on the domain only,
// never on infrastructure or presentation.
//
// Principe intégré — Events (learn/03-events.js) :
//   Un eventBus optionnel est injecté ; le use case émet des événements
//   métier sans rien savoir de qui les écoute (logger, BDD, stats...).
//
// Principe intégré — Worker Threads (learn/05-worker-threads.js) :
//   Un processorPool optionnel est injecté pour traiter les événements
//   en parallèle si leur nombre dépasse le seuil du pool.
// ══════════════════════════════════════════════════════════════════════

const IActivityRepository = require('../../domain/ports/IActivityRepository');
const ActivityResultDto   = require('../dto/ActivityResultDto');

class GetUserActivityUseCase {
  #repository;
  #defaultLimit;
  #eventBus;        // optionnel — AppEventBus pour publier des événements métier
  #processorPool;   // optionnel — EventProcessorPool pour traitement parallèle

  /**
   * @param {IActivityRepository} repository
   * @param {number}              defaultLimit
   * @param {object}              [options]
   * @param {EventEmitter}        [options.eventBus]      AppEventBus (learn/03-events.js)
   * @param {object}              [options.processorPool] EventProcessorPool (learn/05-worker-threads.js)
   */
  constructor(repository, defaultLimit = 30, options = {}) {
    if (!(repository instanceof IActivityRepository)) {
      throw new TypeError('[UseCase] repository must implement IActivityRepository.');
    }
    if (typeof defaultLimit !== 'number' || defaultLimit < 1) {
      throw new TypeError('[UseCase] defaultLimit must be a positive integer.');
    }
    this.#repository     = repository;
    this.#defaultLimit   = defaultLimit;
    this.#eventBus       = options.eventBus      ?? null;
    this.#processorPool  = options.processorPool ?? null;
  }

  /**
   * Executes the use case.
   * @param {string} username
   * @param {number} [limit]
   * @returns {Promise<ActivityResultDto>}
   */
  async execute(username, limit) {
    this.#validateUsername(username);
    const resolvedLimit = this.#resolveLimit(limit);

    let rawEvents;
    try {
      rawEvents = await this.#repository.getRecentActivity(username, resolvedLimit);
    } catch (err) {
      // Émet l'événement d'erreur si un bus est disponible
      this.#eventBus?.emit('activity:error', { username, error: err.message });
      throw err;
    }

    // Si un pool de workers est disponible, traite les événements en parallèle
    const processedEvents = this.#processorPool
      ? await this.#processorPool.process(rawEvents)
      : rawEvents;

    // Publie l'événement de succès (logger, BDD, stats... s'y abonnent)
    this.#eventBus?.emit('activity:fetched', {
      username,
      count : processedEvents.length,
      limit : resolvedLimit,
    });

    return new ActivityResultDto(username, processedEvents);
  }

  // ── Private validation ────────────────────────────────────────────────
  #validateUsername(username) {
    if (typeof username !== 'string' || !username.trim()) {
      throw new TypeError('[UseCase] username must be a non-empty string.');
    }
    // GitHub username rules: letters, digits, hyphens, max 39 characters
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(username.trim())) {
      throw new Error(`[UseCase] Invalid GitHub username: "${username}".`);
    }
  }

  #resolveLimit(limit) {
    const n = parseInt(limit, 10);
    if (isNaN(n) || n < 1) return this.#defaultLimit;
    return Math.min(n, 100); // GitHub API hard cap
  }
}

module.exports = GetUserActivityUseCase;
