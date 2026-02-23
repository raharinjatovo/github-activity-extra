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
// ══════════════════════════════════════════════════════════════════════

const IActivityRepository = require('../../domain/ports/IActivityRepository');
const ActivityResultDto   = require('../dto/ActivityResultDto');

class GetUserActivityUseCase {
  #repository;
  #defaultLimit;

  /**
   * @param {IActivityRepository} repository
   * @param {number} defaultLimit
   */
  constructor(repository, defaultLimit = 30) {
    if (!(repository instanceof IActivityRepository)) {
      throw new TypeError('[UseCase] repository must implement IActivityRepository.');
    }
    if (typeof defaultLimit !== 'number' || defaultLimit < 1) {
      throw new TypeError('[UseCase] defaultLimit must be a positive integer.');
    }
    this.#repository   = repository;
    this.#defaultLimit = defaultLimit;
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

    const rawEvents = await this.#repository.getRecentActivity(username, resolvedLimit);

    return new ActivityResultDto(username, rawEvents);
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
