/**
 * =============================================================================
 *  NODE.JS — EVENTS ET EVENTEMITTER
 * =============================================================================
 *
 *  CONCEPT CLÉ :
 *  Node.js est construit sur le pattern "Observer" / "Pub-Sub".
 *  L'EventEmitter est la colonne vertébrale de Node.js :
 *    - Les Streams EN SONT un
 *    - Le serveur HTTP EN EST un
 *    - Le process lui-même EN EST un (process.on('exit', ...))
 *
 *  Fonctionnement :
 *  1. Un émetteur (.emit) publie un événement nommé avec des données
 *  2. Des écouteurs (.on) reçoivent cet événement et réagissent
 *  → Découplage total : l'émetteur ne sait pas qui l'écoute
 *
 *  Pour lancer ce fichier : node learn/03-events.js
 * =============================================================================
 */

'use strict';

const { EventEmitter } = require('node:events');

const section = (title) => console.log(`\n${'═'.repeat(60)}\n  ${title}\n${'═'.repeat(60)}`);
const log = (...args) => console.log(' ', ...args);


// =============================================================================
// 1. BASES — on(), emit(), off()
// =============================================================================
section('1. BASES — on(), emit(), off()');

const emitter = new EventEmitter();

// .on(event, listener) — abonne un écouteur (persiste pour tous les futurs émissions)
emitter.on('message', (text) => {
  log('[on] message reçu:', text);
});

// .once(event, listener) — s'abonne UNE seule fois, puis se désabonne automatiquement
emitter.once('message', (text) => {
  log('[once] ceci ne s\'affichera qu\'une seule fois:', text);
});

emitter.emit('message', 'Bonjour !');   // déclenche les 2 listeners
emitter.emit('message', 'Deuxième ?');  // déclenche seulement le listener .on()


// =============================================================================
// 2. PASSER PLUSIEURS ARGUMENTS
// =============================================================================
section('2. Passer plusieurs arguments dans emit()');

emitter.on('login', (username, timestamp) => {
  log(`[login] ${username} connecté à ${new Date(timestamp).toLocaleTimeString()}`);
});

emitter.emit('login', 'Alice', Date.now());
emitter.emit('login', 'Bob',   Date.now());


// =============================================================================
// 3. CRÉER SA PROPRE CLASSE QUI ÉTEND EVENTEMITTER
// =============================================================================
section('3. Classe custom qui étend EventEmitter');

/**
 * Pattern très courant dans Node.js :
 * Ta classe métier HÉRITE de EventEmitter, et émet des événements
 * à des moments clés de sa vie (fetch démarré, résultat reçu, erreur).
 *
 * Avantage : les consommateurs réagissent sans que la classe le sache.
 * C'est exactement le principe Open/Closed (SOLID).
 */
class DataFetcher extends EventEmitter {
  constructor(name) {
    super();
    this.name = name;
  }

  async fetch(url) {
    this.emit('start', { url, fetcher: this.name });  // annonce le début

    try {
      // Simule une opération asynchrone (fetch réseau, BDD, etc.)
      await new Promise(resolve => setTimeout(resolve, 50));

      const fakeData = { result: `Données de ${url}`, count: 42 };
      this.emit('data', fakeData);                    // livre le résultat
      this.emit('end',  { duration: 50 });            // annonce la fin

    } catch (err) {
      this.emit('error', err);  // ⚠️ 'error' est spécial : sans listener → crash !
    }
  }
}

const fetcher = new DataFetcher('GitHubFetcher');

// Les listeners peuvent être attachés APRÈS la construction (découplage)
fetcher.on('start', ({ url, fetcher: name }) =>
  log(`[${name}] Début du fetch → ${url}`));

fetcher.on('data',  (data) =>
  log('[data] reçu:', JSON.stringify(data)));

fetcher.on('end',   ({ duration }) =>
  log(`[end] terminé en ${duration}ms`));

fetcher.on('error', (err) =>
  log('[error]', err.message));

fetcher.fetch('https://api.github.com/users/torvalds/events');


// =============================================================================
// 4. L'ÉVÉNEMENT 'error' — cas spécial
// =============================================================================
section('4. L\'événement error — cas spécial');

/**
 * 'error' est le seul événement qui a un comportement spécial :
 * Si tu fais emit('error', ...) SANS listener attaché
 * → Node.js throw l'erreur et crash le process.
 *
 * Règle : toujours avoir un listener 'error' sur tes EventEmitters.
 */
const risky = new EventEmitter();

// Sans ce listener, le emit('error') ci-dessous ferait crasher le process
risky.on('error', (err) => {
  log('[error géré] pas de crash grâce au listener:', err.message);
});

risky.emit('error', new Error('Quelque chose a mal tourné'));


// =============================================================================
// 5. GÉRER PLUSIEURS LISTENERS — listenerCount, removeListener
// =============================================================================
section('5. Gérer les listeners');

const bus = new EventEmitter();

const handler1 = (data) => log('[handler1]', data);
const handler2 = (data) => log('[handler2]', data);

bus.on('event', handler1);
bus.on('event', handler2);

log('Nombre de listeners avant :', bus.listenerCount('event'));

bus.emit('event', 'ping');

// Supprimer un listener spécifique (important pour éviter les fuites mémoire)
bus.off('event', handler1);  // alias de .removeListener()

log('Nombre de listeners après off() :', bus.listenerCount('event'));

bus.emit('event', 'pong');  // seulement handler2

// Supprimer TOUS les listeners d'un événement
bus.removeAllListeners('event');
log('Nombre après removeAllListeners() :', bus.listenerCount('event'));


// =============================================================================
// 6. AVERTISSEMENT : trop de listeners (maxListeners)
// =============================================================================
section('6. MaxListeners — éviter les fuites mémoire');

/**
 * Par défaut, Node.js affiche un WARNING si tu attaches plus de 10 listeners
 * sur le même événement → probablement une fuite mémoire (listeners non supprimés).
 *
 * Tu peux ajuster cette limite :
 */
const myEmitter = new EventEmitter();
myEmitter.setMaxListeners(20); // OK pour avoir plus de 10 listeners

log('MaxListeners par défaut :', new EventEmitter().getMaxListeners()); // 10


// =============================================================================
// 7. CAS CONCRET — Un Event Bus centralisé (pattern Pub/Sub)
// =============================================================================
section('7. CAS CONCRET — AppEventBus (Pub/Sub global)');

/**
 * Dans une vraie application, on crée souvent un "bus d'événements" global :
 * une instance unique d'EventEmitter qui sert de canal de communication
 * entre les différents modules.
 *
 * Avantage : Module A peut publier un événement sans RIEN savoir de Module B.
 * C'est le cœur du principe de découplage.
 *
 * C'est exactement ce qu'on a intégré dans le projet github-activity :
 *   See → src/infrastructure/events/AppEventBus.js
 */
class AppEventBus extends EventEmitter {
  // Événements disponibles — liste statique pour éviter les typos
  static Events = Object.freeze({
    ACTIVITY_FETCHED : 'activity:fetched',
    FETCH_ERROR      : 'activity:error',
    CACHE_HIT        : 'cache:hit',
    CACHE_MISS       : 'cache:miss',
    CACHE_SAVED      : 'cache:saved',
  });

  // Singleton pattern : une seule instance dans tout le process
  static #instance = null;
  static getInstance() {
    if (!AppEventBus.#instance) AppEventBus.#instance = new AppEventBus();
    return AppEventBus.#instance;
  }
}

// Module A : le use case publie
const bus2 = AppEventBus.getInstance();
bus2.on(AppEventBus.Events.ACTIVITY_FETCHED, ({ username, count }) => {
  log(`[analytics] ${username} → ${count} événements récupérés`);
});
bus2.on(AppEventBus.Events.CACHE_HIT, ({ username }) => {
  log(`[logger] cache HIT pour ${username}`);
});

// Module B : le repository publie aussi sur le même bus
bus2.emit(AppEventBus.Events.ACTIVITY_FETCHED, { username: 'torvalds', count: 30 });
bus2.emit(AppEventBus.Events.CACHE_HIT,        { username: 'torvalds' });


// =============================================================================
// 8. process — L'EventEmitter système
// =============================================================================
section('8. process — EventEmitter natif de Node.js');

/**
 * process lui-même est un EventEmitter. Quelques événements utiles :
 */

// Exécuté quand le process s'apprête à quitter (SYNCHRONE — ne pas faire d'async)
process.on('exit', (code) => {
  // On ne peut PAS faire d'appels async ici
  log(`[process] exit avec code ${code}`);
});

// Capture les exceptions non gérées (dernier recours — log + sortie propre)
process.on('uncaughtException', (err) => {
  log('[process] uncaughtException :', err.message);
  // En prod : log l'erreur, puis process.exit(1)
});

// Capture les Promises rejetées sans .catch()
process.on('unhandledRejection', (reason) => {
  log('[process] unhandledRejection :', reason);
});

log('[process] pid:', process.pid, '| platform:', process.platform);

setTimeout(() => {
  section('RÉSUMÉ');
  log('EventEmitter est la base de TOUT dans Node.js.');
  log('');
  log('.on(event, fn)           → écoute pour toujours');
  log('.once(event, fn)         → écoute une seule fois');
  log('.off(event, fn)          → supprime un listener (évite les fuites)');
  log('.emit(event, ...args)    → publie un événement avec des données');
  log('.listenerCount(event)    → nombre de listeners actifs');
  log('');
  log('Règles d\'or :');
  log('  1. Toujours gérer l\'événement "error"');
  log('  2. Toujours appeler .off() quand un listener n\'est plus nécessaire');
  log('  3. Utilise un AppEventBus singleton pour découpler tes modules');
  log('  4. Liste tes événements comme des constantes (évite les typos)');
}, 200);
