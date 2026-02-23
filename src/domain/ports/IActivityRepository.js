'use strict';

// ══════════════════════════════════════════════════════════════════════
// DOMAIN — Port IActivityRepository
//
// A "port" in Clean Architecture is an INTERFACE (a contract).
// It defines what the domain EXPECTS from the infrastructure,
// without ever knowing how it is implemented.
//
// Here: the domain knows it can request GitHub events
// via getRecentActivity(), but it has no idea whether the data
// comes from HTTP, a file, a database, or a test mock.
// ══════════════════════════════════════════════════════════════════════

class IActivityRepository {
  constructor() {
    if (new.target === IActivityRepository) {
      throw new Error('[Domain] IActivityRepository is an interface — do not instantiate directly.');
    }
  }

  /**
   * Fetches recent events for a GitHub user.
   * @param {string} username
   * @param {number} limit
   * @returns {Promise<Array>} array of raw event objects
   */
  async getRecentActivity(_username, _limit) {
    throw new Error(`[Domain] "${this.constructor.name}" must implement getRecentActivity().`);
  }
}

module.exports = IActivityRepository;
