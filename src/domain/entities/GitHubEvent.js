'use strict';

// ══════════════════════════════════════════════════════════════════════
// DOMAIN — Abstract entity GitHubEvent
//
// The Domain layer is the CORE of Clean Architecture.
// It depends on NOTHING else (no HTTP, no terminal, nothing).
// All pure business rules live here.
// ══════════════════════════════════════════════════════════════════════

class GitHubEvent {
  #rawEvent;
  #date;

  constructor(rawEvent) {
    if (new.target === GitHubEvent) {
      throw new Error('[Domain] GitHubEvent is abstract — instantiate a subclass.');
    }
    if (!rawEvent || typeof rawEvent !== 'object') {
      throw new TypeError('[Domain] rawEvent must be a valid object.');
    }
    if (!rawEvent.repo?.name) {
      throw new TypeError('[Domain] rawEvent.repo.name is missing.');
    }

    this.#rawEvent = rawEvent;
    this.#date     = new Date(rawEvent.created_at);
  }

  // ── Public read-only getters ─────────────────────────────────────────
  get repoName()  { return this.#rawEvent.repo.name; }
  get payload()   { return this.#rawEvent.payload; }
  get eventType() { return this.#rawEvent.type; }

  // ── Abstract method — contract every subclass must fulfill ───────────
  format() {
    throw new Error(`[Domain] "${this.constructor.name}" must implement format().`);
  }

  // ── Concrete method shared by all subclasses ─────────────────────────
  getFormattedDate() {
    return this.#date.toLocaleDateString('en-US', {
      day: '2-digit', month: 'short', year: 'numeric',
    });
  }

  // ── Private static utility exposed as read-only getter ───────────────
  static #capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }
  static get capitalize() { return GitHubEvent.#capitalize; }
}

module.exports = GitHubEvent;
