'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — AppEventBus
//
// Principe appris : Events & EventEmitter (learn/03-events.js)
//
// Un bus d'événements centralisé qui découple les modules.
// Le use case peut émettre "activity:fetched" sans savoir
// qui l'écoute (logger, cache, stats...).
//
// Pattern : Singleton + EventEmitter
// ══════════════════════════════════════════════════════════════════════

const { EventEmitter } = require('node:events');

class AppEventBus extends EventEmitter {
  /**
   * Catalogue immuable des événements de l'application.
   * Utiliser ces constantes évite les erreurs de frappe sur les noms.
   */
  static Events = Object.freeze({
    ACTIVITY_FETCHED : 'activity:fetched',  // use case a récupéré des événements
    FETCH_ERROR      : 'activity:error',    // une erreur s'est produite
    CACHE_HIT        : 'cache:hit',         // réponse servie depuis le cache
    CACHE_MISS       : 'cache:miss',        // pas en cache → requête API lancée
    CACHE_SAVED      : 'cache:saved',       // résultat sauvegardé en cache
    DB_SAVED         : 'db:saved',          // résultat sauvegardé en BDD
  });

  // ── Singleton ──────────────────────────────────────────────────────
  static #instance = null;

  static getInstance() {
    if (!AppEventBus.#instance) {
      AppEventBus.#instance = new AppEventBus();
      // Autorise plus de 10 listeners (modules multiples qui s'abonnent)
      AppEventBus.#instance.setMaxListeners(30);
    }
    return AppEventBus.#instance;
  }

  /**
   * Réinitialise le singleton (utile pour les tests unitaires).
   */
  static reset() {
    if (AppEventBus.#instance) {
      AppEventBus.#instance.removeAllListeners();
      AppEventBus.#instance = null;
    }
  }
}

module.exports = AppEventBus;
