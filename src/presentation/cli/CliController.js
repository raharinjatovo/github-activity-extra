'use strict';

// ══════════════════════════════════════════════════════════════════════
// PRESENTATION — CliController
//
// Orchestrates the presentation layer: parses arguments, calls the
// use case, and passes the result to the renderer.
// This is the only place that touches process.argv and process.exit.
//
// Principe intégré — Streams (learn/02-streams.js) :
//   Le flag --export <fichier> déclenche un export NDJSON via pipeline.
//   Les événements sont écrits en streaming sans tout charger en mémoire.
//
//   Usage : github-activity torvalds --export activity.ndjson
// ══════════════════════════════════════════════════════════════════════

const GetUserActivityUseCase = require('../../application/usecases/GetUserActivityUseCase');
const IRenderer              = require('../../domain/ports/IRenderer');

class CliController {
  #useCase;
  #renderer;
  #exporter;   // optionnel — ActivityExporter (Streams, learn/02-streams.js)

  /**
   * @param {GetUserActivityUseCase} useCase
   * @param {IRenderer}             renderer
   * @param {object}                [options]
   * @param {object}                [options.exporter]  ActivityExporter
   */
  constructor(useCase, renderer, options = {}) {
    if (!(useCase instanceof GetUserActivityUseCase)) {
      throw new TypeError('[CLI] useCase must be an instance of GetUserActivityUseCase.');
    }
    if (!(renderer instanceof IRenderer)) {
      throw new TypeError('[CLI] renderer must implement IRenderer.');
    }
    this.#useCase  = useCase;
    this.#renderer = renderer;
    this.#exporter = options.exporter ?? null;
  }

  /**
   * Main CLI entry point.
   * @param {string[]} args — process.argv.slice(2)
   * @returns {Promise<boolean>} true on success, false on failure
   */
  async handle(args) {
    const { username, exportFile } = this.#parseArgs(args);

    if (!username) {
      this.#renderer.renderUsage();
      return false;
    }

    try {
      const result = await this.#useCase.execute(username);
      this.#renderer.render(result.username, result.events);

      // ── Export NDJSON via pipeline (Streams) ───────────────────────
      if (exportFile && this.#exporter) {
        const { filePath, count } = await this.#exporter.export(result.events, exportFile);
        process.stderr.write(`\x1b[2m[export] ${count} événements → ${filePath}\x1b[0m\n`);
      }

      return true;
    } catch (err) {
      this.#renderer.renderError(err.message);
      return false;
    }
  }

  // ── Private ───────────────────────────────────────────────────────────

  /**
   * Parse les arguments CLI :
   *   github-activity <username> [--export <fichier>]
   */
  #parseArgs(args) {
    if (!Array.isArray(args) || args.length === 0) {
      return { username: null, exportFile: null };
    }

    const username = args[0]?.trim() || null;

    // Cherche --export <fichier>
    const exportIdx = args.indexOf('--export');
    const exportFile = exportIdx !== -1 ? (args[exportIdx + 1] ?? null) : null;

    return { username, exportFile };
  }
}

module.exports = CliController;
