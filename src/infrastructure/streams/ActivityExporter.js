'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — ActivityExporter (Streams)
//
// Principe appris : Les Streams (learn/02-streams.js)
//
// Exporte des événements GitHub vers un fichier .ndjson (Newline-Delimited
// JSON) en utilisant un pipeline de streams :
//
//   Readable (événements)
//     → NdJsonTransform (Transform : objet JS → ligne JSON)
//     → fs.createWriteStream (Writable : fichier sur disque)
//
// Avantage : fonctionne pour 10 ou 100 000 événements sans jamais tout
// charger en mémoire — même principe que lire un fichier de 10 Go.
//
// Usage dans le CLI : github-activity torvalds --export activity.ndjson
// ══════════════════════════════════════════════════════════════════════

const { Readable, Transform, pipeline } = require('node:stream');
const { promisify }                      = require('node:util');
const fs                                 = require('node:fs');
const path                               = require('node:path');

const pipelineAsync = promisify(pipeline);

// ── 1. Transform Stream : objet JS → ligne JSON ──────────────────────────────
/**
 * Prend chaque objet d'événement GitHub en entrée (objectMode),
 * et émet une ligne JSON terminée par \n en sortie.
 * C'est le format NDJSON (Newline-Delimited JSON) — courant pour
 * les logs, exports et pipelines de données.
 */
class NdJsonTransform extends Transform {
  #lineCount = 0;

  constructor() {
    super({
      readableObjectMode : false, // sortie : Buffer/string
      writableObjectMode : true,  // entrée : objets JS
    });
  }

  _transform(event, _encoding, callback) {
    try {
      const line = JSON.stringify(event) + '\n';
      this.push(line);
      this.#lineCount++;
      callback();
    } catch (err) {
      callback(err);
    }
  }

  get lineCount() { return this.#lineCount; }
}


// ── 2. ActivityExporter ───────────────────────────────────────────────────────
class ActivityExporter {
  /**
   * Exporte un tableau d'événements vers un fichier NDJSON via pipeline().
   *
   * Pipeline :  Readable(events) → NdJsonTransform → WriteStream(filePath)
   *
   * pipeline() est utilisé (pas pipe()) pour garantir que tous les streams
   * sont détruits proprement en cas d'erreur (voir learn/02-streams.js §6).
   *
   * @param {object[]} events   — tableau d'événements GitHub
   * @param {string}   filePath — chemin du fichier de sortie
   * @returns {Promise<{ filePath: string, count: number }>}
   */
  async export(events, filePath) {
    if (!Array.isArray(events) || events.length === 0) {
      throw new Error('[Exporter] Aucun événement à exporter.');
    }

    const absPath = path.resolve(filePath);

    // ── Readable : émet chaque événement comme un "chunk" objet ──────
    const source = Readable.from(events, { objectMode: true });

    // ── Transform : sérialise chaque objet en ligne JSON ─────────────
    const serializer = new NdJsonTransform();

    // ── Writable : écrit dans le fichier ─────────────────────────────
    const dest = fs.createWriteStream(absPath, { encoding: 'utf8' });

    // ── pipeline() connecte tout et gère les erreurs proprement ──────
    await pipelineAsync(source, serializer, dest);

    return { filePath: absPath, count: serializer.lineCount };
  }
}

module.exports = ActivityExporter;
