'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — EventProcessorWorker (Worker Thread)
//
// Principe appris : Worker Threads (learn/05-worker-threads.js)
//
// Ce fichier est DOUBLE rôle grâce à isMainThread :
//   - Quand lancé directement    → code main (exporte EventProcessorPool)
//   - Quand lancé via new Worker → code worker (traite les événements)
//
// Le worker reçoit un batch d'événements bruts, applique le formatage
// lourd (tri, déduplication, enrichissement) sans bloquer l'event loop.
// ══════════════════════════════════════════════════════════════════════

const {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} = require('node:worker_threads');

const os = require('node:os');

// =============================================================================
// CODE WORKER — s'exécute dans le thread secondaire
// =============================================================================
if (!isMainThread) {
  const { events } = workerData;

  try {
    const result = processEventsBatch(events);
    parentPort.postMessage({ ok: true, result });
  } catch (err) {
    parentPort.postMessage({ ok: false, error: err.message });
  }
  return; // stop ici pour le worker
}

/**
 * Logique de traitement appliquée dans le worker.
 * (pure, sans I/O, sans accès à des ressources externes)
 *
 * @param {object[]} events — événements bruts GitHub
 * @returns {object[]}      — événements enrichis et triés
 */
function processEventsBatch(events) {
  // 1. Déduplique par ID
  const seen = new Set();
  const unique = events.filter(e => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  // 2. Trie par date décroissante
  unique.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  // 3. Enrichit chaque événement
  return unique.map(e => ({
    ...e,
    _processed : true,
    _repo      : e.repo?.name ?? 'unknown',
    _actor     : e.actor?.login ?? 'unknown',
  }));
}


// =============================================================================
// CODE MAIN — exporte le Pool (utilisé par le container)
// =============================================================================

/**
 * Pool de workers pour traiter des événements GitHub en parallèle.
 * Utilisé seulement si le nombre d'événements dépasse WORKER_THRESHOLD.
 * En dessous, le traitement synchrone est plus rapide (overhead des threads).
 */
const WORKER_THRESHOLD = 50;  // sous ce seuil, on traite en synchrone

class EventProcessorPool {
  #maxWorkers;

  constructor(maxWorkers = os.cpus().length) {
    this.#maxWorkers = Math.max(1, maxWorkers);
  }

  /**
   * Traite un tableau d'événements bruts.
   * Utilise des workers si la quantité dépasse WORKER_THRESHOLD.
   *
   * @param {object[]} events
   * @returns {Promise<object[]>}
   */
  async process(events) {
    if (!Array.isArray(events) || events.length === 0) return [];

    // Seuil bas → traitement synchrone (plus rapide que spawn un worker)
    if (events.length < WORKER_THRESHOLD) {
      return processEventsBatch(events);
    }

    // Découpe en batches égaux (un par worker)
    const batches = this.#splitIntoBatches(events, this.#maxWorkers);

    const results = await Promise.all(
      batches.map(batch => this.#runWorker(batch))
    );

    return results.flat();
  }

  // ── Private ────────────────────────────────────────────────────────────

  #splitIntoBatches(array, count) {
    const size    = Math.ceil(array.length / count);
    const batches = [];
    for (let i = 0; i < array.length; i += size) {
      batches.push(array.slice(i, i + size));
    }
    return batches;
  }

  #runWorker(events) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(__filename, {   // ce même fichier
        workerData: { events }
      });

      worker.on('message', (msg) => {
        if (msg.ok) resolve(msg.result);
        else        reject(new Error(msg.error));
      });

      worker.on('error',  reject);
      worker.on('exit',   (code) => {
        if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
      });
    });
  }
}

module.exports = EventProcessorPool;
