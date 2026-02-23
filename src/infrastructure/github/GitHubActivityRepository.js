'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — GitHubActivityRepository
//
// This is the ADAPTER that implements the IActivityRepository port
// from the domain. It bridges the GitHub API and the domain layer.
//
// The domain only knows IActivityRepository.
// Clean Architecture guarantees that if the GitHub API changes,
// only THIS file needs to be updated — nothing in domain or application.
// ══════════════════════════════════════════════════════════════════════

const IActivityRepository = require('../../domain/ports/IActivityRepository');
const { HttpClient }      = require('../http/HttpClient');

class GitHubActivityRepository extends IActivityRepository {
  #httpClient;
  #baseUrl;

  /**
   * @param {HttpClient} httpClient
   */
  constructor(httpClient) {
    super();
    if (!(httpClient instanceof HttpClient)) {
      throw new TypeError('[Repository] httpClient must be an instance of HttpClient.');
    }
    this.#httpClient = httpClient;
    this.#baseUrl    = 'https://api.github.com';
  }

  /**
   * Port implementation — fetches events from the GitHub API.
   * @param {string} username
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  async getRecentActivity(username, limit) {
    const url = `${this.#baseUrl}/users/${username}/events?per_page=${limit}`;

    const { statusCode, body } = await this.#httpClient.get(url);

    this.#handleHttpError(statusCode, username);

    return this.#parseBody(body);
  }

  // ── Private methods ───────────────────────────────────────────────────
  #handleHttpError(statusCode, username) {
    if (statusCode === 404) throw new Error(`User "${username}" not found on GitHub.`);
    if (statusCode === 403) throw new Error('GitHub API rate limit reached. Try again in a few minutes.');
    if (statusCode === 401) throw new Error('Unauthorized. Invalid or missing GitHub token.');
    if (statusCode === 422) throw new Error('Invalid parameters sent to the GitHub API.');
    if (statusCode !== 200) throw new Error(`GitHub API error: HTTP ${statusCode}`);
  }

  #parseBody(body) {
    try {
      const parsed = JSON.parse(body);
      if (!Array.isArray(parsed)) {
        throw new Error('GitHub API response is not an array.');
      }
      return parsed;
    } catch (err) {
      throw new Error(`[Repository] Invalid JSON response: ${err.message}`);
    }
  }
}

module.exports = GitHubActivityRepository;
