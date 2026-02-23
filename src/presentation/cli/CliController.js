'use strict';

// ══════════════════════════════════════════════════════════════════════
// PRESENTATION — CliController
//
// Orchestrates the presentation layer: parses arguments, calls the
// use case, and passes the result to the renderer.
// This is the only place that touches process.argv and process.exit.
// ══════════════════════════════════════════════════════════════════════

const GetUserActivityUseCase = require('../../application/usecases/GetUserActivityUseCase');
const IRenderer              = require('../../domain/ports/IRenderer');

class CliController {
  #useCase;
  #renderer;

  /**
   * @param {GetUserActivityUseCase} useCase
   * @param {IRenderer} renderer
   */
  constructor(useCase, renderer) {
    if (!(useCase instanceof GetUserActivityUseCase)) {
      throw new TypeError('[CLI] useCase must be an instance of GetUserActivityUseCase.');
    }
    if (!(renderer instanceof IRenderer)) {
      throw new TypeError('[CLI] renderer must implement IRenderer.');
    }
    this.#useCase  = useCase;
    this.#renderer = renderer;
  }

  /**
   * Main CLI entry point.
   * @param {string[]} args — process.argv.slice(2)
   * @returns {Promise<boolean>} true on success, false on failure
   */
  async handle(args) {
    const username = this.#parseUsername(args);

    if (!username) {
      this.#renderer.renderUsage();
      return false;
    }

    try {
      const result = await this.#useCase.execute(username);
      this.#renderer.render(result.username, result.events);
      return true;
    } catch (err) {
      this.#renderer.renderError(err.message);
      return false;
    }
  }

  // ── Private ───────────────────────────────────────────────────────────
  #parseUsername(args) {
    if (!Array.isArray(args) || args.length === 0) return null;
    const raw = args[0]?.trim();
    return raw || null;
  }
}

module.exports = CliController;
