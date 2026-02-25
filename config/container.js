'use strict';

// Charge les variables d'environnement depuis .env (si présent)
require('dotenv').config();

// ══════════════════════════════════════════════════════════════════════
// CONFIG — Composition Root (Dependency Injection Container)
//
// This is the ONLY place in the project where all layers know each other.
// It assembles the pieces like a puzzle:
//   Infrastructure → Application → Presentation
//
// Principes intégrés ici :
//
//   Events (learn/03-events.js)
//     → AppEventBus : découple le use case du logger et de la BDD.
//       Le use case émet 'activity:fetched' et des listeners réagissent.
//
//   fs / Cache (learn/04-fs.js)
//     → FileCacheRepository : décore GitHubActivityRepository.
//       Avant chaque requête API, vérifie si un cache récent existe sur disque.
//
//   Worker Threads (learn/05-worker-threads.js)
//     → EventProcessorPool : traite les événements en worker threads
//       si leur nombre dépasse 50 (sinon overhead inutile).
//
//   Base de données (learn/06-database.js)
//     → PostgresDatabase si DATABASE_URL est défini dans .env
//     → JsonFileDatabase sinon (fallback sans dépendance externe)
// ══════════════════════════════════════════════════════════════════════

const { NativeHttpsClient }    = require('../src/infrastructure/http/HttpClient');
const GitHubActivityRepository = require('../src/infrastructure/github/GitHubActivityRepository');
const GetUserActivityUseCase   = require('../src/application/usecases/GetUserActivityUseCase');
const ColorPalette             = require('../src/presentation/renderer/ColorPalette');
const TerminalRenderer         = require('../src/presentation/renderer/TerminalRenderer');
const CliController            = require('../src/presentation/cli/CliController');

// ── Nouveaux modules (principes intégrés) ────────────────────────────
const AppEventBus          = require('../src/infrastructure/events/AppEventBus');
const FileCacheRepository  = require('../src/infrastructure/cache/FileCacheRepository');
const EventProcessorPool   = require('../src/infrastructure/workers/EventProcessorPool');
const JsonFileDatabase     = require('../src/infrastructure/db/JsonFileDatabase');
const PostgresDatabase     = require('../src/infrastructure/db/PostgresDatabase');
const ActivityExporter     = require('../src/infrastructure/streams/ActivityExporter');

function createContainer(options = {}) {
  const timeoutMs    = options.timeoutMs    ?? 8000;
  const defaultLimit = options.defaultLimit ?? 30;
  const useCache     = options.useCache     ?? true;
  const useWorkers   = options.useWorkers   ?? true;

  // ── Infrastructure — Events (learn/03-events.js) ─────────────────────
  const bus = AppEventBus.getInstance();

  // ── Infrastructure — HTTP + GitHub API ───────────────────────────────
  const httpClient     = new NativeHttpsClient(timeoutMs);
  const githubRepo     = new GitHubActivityRepository(httpClient);

  // ── Infrastructure — Cache (learn/04-fs.js) ──────────────────────────
  // FileCacheRepository décore githubRepo : vérifie le cache avant chaque appel
  const repository = useCache
    ? new FileCacheRepository(githubRepo, { ttlMs: options.cacheTtlMs ?? 5 * 60 * 1000 })
    : githubRepo;

  // ── Infrastructure — Worker Pool (learn/05-worker-threads.js) ────────
  const processorPool = useWorkers ? new EventProcessorPool() : null;

  // ── Infrastructure — Base de données ──────────────────────────────────────
  // Si DATABASE_URL est défini → PostgreSQL, sinon → fichier JSON (aucune dép)
  const usingPostgres = !!process.env.DATABASE_URL;
  const db = usingPostgres
    ? new PostgresDatabase(process.env.DATABASE_URL)
    : new JsonFileDatabase();

  if (usingPostgres) {
    process.stderr.write('\x1b[2m[db] PostgreSQL actif\x1b[0m\n');
  }

  // ── Event listeners — abonnement au bus ──────────────────────────────
  // Listener 1 : persiste les métadonnées de chaque fetch en BDD
  // La promesse est stockée pour que main.js puisse l'attendre avant disconnect
  let pendingSave = null;
  bus.on(AppEventBus.Events.ACTIVITY_FETCHED, ({ username, count }) => {
    pendingSave = db.saveActivity(username, new Array(count).fill(null))
      .catch(err => process.stderr.write(`\x1b[31m[db] erreur saveActivity: ${err.message}\x1b[0m\n`));
  });

  // Listener 2 : indicateurs visuels du cache (stderr pour ne pas polluer stdout)
  bus.on(AppEventBus.Events.CACHE_HIT,  ({ username }) =>
    process.stderr.write(`\x1b[2m[cache] ✓ ${username} — servi depuis le cache\x1b[0m\n`));
  bus.on(AppEventBus.Events.CACHE_MISS, ({ username }) =>
    process.stderr.write(`\x1b[2m[cache] ↓ ${username} — appel API GitHub\x1b[0m\n`));

  // ── Application layer ────────────────────────────────────────────────
  const useCase = new GetUserActivityUseCase(repository, defaultLimit, {
    eventBus     : bus,
    processorPool: processorPool,
  });

  // ── Infrastructure — Streams (learn/02-streams.js) ──────────────────
  // ActivityExporter : pipeline Readable → NdJsonTransform → WriteStream
  const exporter = new ActivityExporter();

  // ── Presentation layer ───────────────────────────────────────────────
  const palette    = new ColorPalette();
  const renderer   = new TerminalRenderer(palette);
  const controller = new CliController(useCase, renderer, { exporter });

  return { controller, useCase, renderer, repository, httpClient, bus, db, exporter,
    getPendingSave: () => pendingSave };
}

module.exports = { createContainer };
