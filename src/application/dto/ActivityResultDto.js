'use strict';

// ══════════════════════════════════════════════════════════════════════
// APPLICATION — DTO (Data Transfer Object)
//
// A DTO is a simple object that carries data between layers
// without any business logic.
// It shields the domain from the exact structure of the GitHub API.
// ══════════════════════════════════════════════════════════════════════

class ActivityResultDto {
  #username;
  #events;
  #fetchedAt;

  constructor(username, events) {
    if (typeof username !== 'string' || !username.trim()) {
      throw new TypeError('[DTO] username must be a non-empty string.');
    }
    if (!Array.isArray(events)) {
      throw new TypeError('[DTO] events must be an array.');
    }
    this.#username  = username.trim();
    this.#events    = Object.freeze([...events]); // immutable copy
    this.#fetchedAt = new Date();
  }

  get username()  { return this.#username; }
  get events()    { return this.#events; }
  get fetchedAt() { return this.#fetchedAt; }
  get count()     { return this.#events.length; }
}

module.exports = ActivityResultDto;
