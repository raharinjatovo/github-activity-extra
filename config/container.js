'use strict';

// ══════════════════════════════════════════════════════════════════════
// CONFIG — Composition Root (Dependency Injection Container)
//
// This is the ONLY place in the project where all layers know each other.
// It assembles the pieces like a puzzle:
//   Infrastructure → Application → Presentation
//
// If tomorrow you want to swap NativeHttpsClient for FetchHttpsClient,
// you change ONE line here. Nothing else changes.
// ══════════════════════════════════════════════════════════════════════

const { NativeHttpsClient }    = require('../src/infrastructure/http/HttpClient');
const GitHubActivityRepository = require('../src/infrastructure/github/GitHubActivityRepository');
const GetUserActivityUseCase   = require('../src/application/usecases/GetUserActivityUseCase');
const ColorPalette             = require('../src/presentation/renderer/ColorPalette');
const TerminalRenderer         = require('../src/presentation/renderer/TerminalRenderer');
const CliController            = require('../src/presentation/cli/CliController');

function createContainer(options = {}) {
  const timeoutMs    = options.timeoutMs    ?? 8000;
  const defaultLimit = options.defaultLimit ?? 30;

  // ── Infrastructure layer ─────────────────────────────────────────────
  const httpClient = new NativeHttpsClient(timeoutMs);
  const repository = new GitHubActivityRepository(httpClient);

  // ── Application layer ────────────────────────────────────────────────
  const useCase    = new GetUserActivityUseCase(repository, defaultLimit);

  // ── Presentation layer ───────────────────────────────────────────────
  const palette    = new ColorPalette();
  const renderer   = new TerminalRenderer(palette);
  const controller = new CliController(useCase, renderer);

  return { controller, useCase, renderer, repository, httpClient };
}

module.exports = { createContainer };
