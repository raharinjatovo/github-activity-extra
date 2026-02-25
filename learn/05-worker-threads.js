/**
 * =============================================================================
 *  NODE.JS — WORKER THREADS
 * =============================================================================
 *
 *  PROBLÈME : Node.js est SINGLE-THREADED.
 *  La boucle d'événements tourne sur UN seul thread CPU.
 *  Si tu fais un calcul intensif (ex: trier 1M d'objets, hacher un mot de passe,
 *  parser un XML de 100Mo), tu BLOQUES tout le reste — plus aucune requête
 *  HTTP ne peut être traitée pendant ce temps.
 *
 *  SOLUTION : worker_threads
 *  Lance du code dans des threads séparés qui partagent la mémoire du process
 *  (contrairement à child_process qui lance un process entier).
 *
 *  ┌─────────────────────────────────────────────────────────────┐
 *  │  Main Thread   │  Worker 1  │  Worker 2  │  Worker 3       │
 *  │  (event loop)  │  (CPU)     │  (CPU)     │  (CPU)          │
 *  │  [HTTP reqs]   │  [calcul]  │  [calcul]  │  [calcul]       │
 *  └─────────────────────────────────────────────────────────────┘
 *
 *  À NE PAS confondre avec :
 *  - child_process : lance un AUTRE process (plus lourd, pas de mémoire partagée)
 *  - cluster       : fork du process pour les serveurs HTTP multi-core
 *  - worker_threads: threads légers, mémoire partageable via SharedArrayBuffer
 *
 *  Pour lancer ce fichier : node learn/05-worker-threads.js
 * =============================================================================
 */

'use strict';

const { Worker, isMainThread, parentPort, workerData, threadId } = require('node:worker_threads');
const path = require('node:path');

const section = (title) => console.log(`\n${'═'.repeat(60)}\n  ${title}\n${'═'.repeat(60)}`);
const log = (...args) => console.log(' ', ...args);


// =============================================================================
// ARCHITECTURE DU FICHIER
// =============================================================================
/**
 * Un fichier Worker peut être le main thread ET le worker en même temps.
 * isMainThread permet de détecter dans quel contexte on s'exécute.
 *
 * Quand Node exécute ce fichier normalement → isMainThread = true
 * Quand Node l'exécute via new Worker(...) → isMainThread = false
 */

if (!isMainThread) {
  // =========================================================================
  // CE BLOC S'EXÉCUTE DANS LE WORKER THREAD
  // =========================================================================
  // workerData contient les données envoyées depuis le main thread
  const { task, data } = workerData;

  if (task === 'fibonacci') {
    // Calcul récursif intensif (exemplaire pour bloquer le CPU)
    function fibonacci(n) {
      if (n <= 1) return n;
      return fibonacci(n - 1) + fibonacci(n - 2);
    }
    const result = fibonacci(data.n);
    parentPort.postMessage({ type: 'result', result });
  }

  if (task === 'processEvents') {
    // Simule un traitement lourd sur des données
    const processed = data.events.map(event => ({
      ...event,
      processedAt : Date.now(),
      threadId    : threadId,
      summary     : `[Worker ${threadId}] ${event.type} on ${event.repo}`,
    }));
    parentPort.postMessage({ type: 'result', result: processed });
  }

  // Le worker se termine automatiquement quand il n'a plus rien à faire
  return; // Important : stop ici pour ne pas exécuter le code main
}


// =============================================================================
// LE RESTE S'EXÉCUTE UNIQUEMENT DANS LE MAIN THREAD
// =============================================================================


// =============================================================================
// 1. CRÉER ET COMMUNIQUER AVEC UN WORKER
// =============================================================================
section('1. Créer un Worker et communiquer via postMessage');

/**
 * Communication : via des messages (comme postMessage dans le navigateur).
 * Les données sont COPIÉES (structured clone), pas partagées (sauf SharedArrayBuffer).
 */
function runWorker(task, data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, {  // __filename = CE fichier
      workerData: { task, data }             // données envoyées au worker
    });

    // Le worker envoie ses résultats (ou progression) via postMessage
    worker.on('message', (msg) => {
      if (msg.type === 'result') resolve(msg.result);
    });

    // Toujours gérer l'erreur
    worker.on('error',  reject);
    worker.on('exit',   (code) => {
      if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
    });
  });
}

// Fibonacci(40) = calcul lourd (sans worker → bloque l'event loop ~500ms)
(async () => {
  section('1. Worker pour calcul CPU intensif (Fibonacci)');

  const N = 35; // augmente à 42 pour voir le vrai impact

  // SANS worker (mesure le blocage)
  const t1 = Date.now();
  function fibSync(n) { return n <= 1 ? n : fibSync(n-1) + fibSync(n-2); }
  const resDirect = fibSync(N);
  const elapsed1 = Date.now() - t1;
  log(`[sync]   fib(${N}) = ${resDirect} en ${elapsed1}ms (BLOQUE le thread principal)`);

  // AVEC worker (le main thread reste libre)
  const t2 = Date.now();
  const resWorker = await runWorker('fibonacci', { n: N });
  const elapsed2 = Date.now() - t2;
  log(`[worker] fib(${N}) = ${resWorker} en ${elapsed2}ms (thread principal LIBRE pendant ce temps)`);


  // =============================================================================
  // 2. WORKER POOL — Plusieurs workers en parallèle
  // =============================================================================
  section('2. Worker Pool — Traitement parallèle');

  /**
   * Pour traiter plusieurs tâches en parallèle, lance plusieurs workers
   * simultanément. Chacun utilise un core CPU différent.
   *
   * C'est exactement ce qu'on a dans le projet :
   *   See → src/infrastructure/workers/EventProcessorPool.js
   */
  const fakeEvents = [
    { type: 'PushEvent',        repo: 'torvalds/linux' },
    { type: 'PullRequestEvent', repo: 'microsoft/vscode' },
    { type: 'IssuesEvent',      repo: 'nodejs/node' },
    { type: 'WatchEvent',       repo: 'facebook/react' },
  ];

  // Divise en 2 batches et traite en parallèle
  const half = Math.ceil(fakeEvents.length / 2);
  const [batch1, batch2] = [fakeEvents.slice(0, half), fakeEvents.slice(half)];

  const t3 = Date.now();
  const [result1, result2] = await Promise.all([
    runWorker('processEvents', { events: batch1 }),
    runWorker('processEvents', { events: batch2 }),
  ]);
  const elapsed3 = Date.now() - t3;

  const allResults = [...result1, ...result2];
  log(`[pool] ${allResults.length} événements traités en ${elapsed3}ms (2 workers en parallèle)`);
  allResults.forEach(e => log(' ', e.summary));


  // =============================================================================
  // 3. MÉMOIRE PARTAGÉE avec SharedArrayBuffer
  // =============================================================================
  section('3. SharedArrayBuffer — Partage de mémoire entre threads');

  /**
   * Contrairement à postMessage (qui COPIE les données),
   * SharedArrayBuffer permet une VRAIE zone mémoire partagée entre threads.
   *
   * ⚠️  ATTENTION : accès concurrent sans synchronisation = race conditions.
   *      Utilise Atomics pour des opérations atomiques sûres.
   *
   * Cas d'usage : compteurs partagés, buffers audio/vidéo, WebAssembly.
   */
  const sharedBuffer  = new SharedArrayBuffer(4);  // 4 octets
  const sharedArray   = new Int32Array(sharedBuffer);
  sharedArray[0]      = 0;  // compteur partagé initialisé à 0

  log('[SharedArrayBuffer] valeur initiale :', sharedArray[0]);

  // Incrémentation atomique (thread-safe)
  Atomics.add(sharedArray, 0, 42);  // ajoute 42 à l'index 0
  log('[Atomics.add]        valeur après +42 :', sharedArray[0]);

  Atomics.store(sharedArray, 0, 100); // écrit 100 à l'index 0
  log('[Atomics.store]      valeur après store(100) :', sharedArray[0]);

  const old = Atomics.compareExchange(sharedArray, 0, 100, 200);
  // compareExchange : si la valeur à l'index 0 === 100, remplace par 200
  log(`[Atomics.CAS]        ancien: ${old} → nouveau: ${sharedArray[0]}`);


  // =============================================================================
  // 4. QUAND UTILISER LES WORKERS ? (et quand ne pas le faire)
  // =============================================================================
  section('4. Quand utiliser worker_threads ?');

  log('✅ OUI — CPU bound (calcul pur) :');
  log('   - Hachage cryptographique (bcrypt, argon2)');
  log('   - Compression/décompression d\'images ou gros fichiers');
  log('   - Parsing de gros CSV/XML/JSON');
  log('   - Calculs scientifiques, machine learning en JS');
  log('   - Traitement de données massives');
  log('');
  log('❌ NON — I/O bound (réseau, disque) :');
  log('   - Requêtes HTTP/BDD → déjà async, la boucle d\'événements suffit');
  log('   - Lecture/écriture de fichiers → fs async suffit');
  log('   - Attendre une réponse d\'API → await suffit');
  log('');
  log('   Raison : pour l\'I/O, Node.js utilise déjà libuv qui gère');
  log('   l\'asynchronicité en interne sans bloquer ton thread.');
  log('');
  log('Dans le projet :');
  log('  src/infrastructure/workers/EventProcessorPool.js');
  log('  → traitement parallèle si > 50 événements GitHub à formater');

  section('RÉSUMÉ');
  log('isMainThread      → détecte si on est dans le worker ou non');
  log('workerData        → données passées au worker à sa création');
  log('parentPort        → canal de communication worker → main');
  log('postMessage       → envoie un message (copie les données)');
  log('SharedArrayBuffer → mémoire vraiment partagée (utilisez Atomics !)');
  log('Promise.all([w1, w2]) → workers en parallèle = vrais multi-core');
})();
