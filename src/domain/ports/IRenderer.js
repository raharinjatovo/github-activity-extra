'use strict';

// ══════════════════════════════════════════════════════════════════════
// DOMAIN — Port IRenderer
//
// The domain defines the rendering contract here.
// It has no idea whether output goes to a terminal, a web page,
// or a file. The presentation layer implements this contract.
// ══════════════════════════════════════════════════════════════════════

class IRenderer {
  constructor() {
    if (new.target === IRenderer) {
      throw new Error('[Domain] IRenderer is an interface — do not instantiate directly.');
    }
  }

  /** @param {string} username @param {import('../entities/GitHubEvent')[]} events */
  render(_username, _events) {
    throw new Error(`[Domain] "${this.constructor.name}" must implement render().`);
  }

  /** @param {string} message */
  renderError(_message) {
    throw new Error(`[Domain] "${this.constructor.name}" must implement renderError().`);
  }

  renderUsage() {
    throw new Error(`[Domain] "${this.constructor.name}" must implement renderUsage().`);
  }
}

module.exports = IRenderer;
