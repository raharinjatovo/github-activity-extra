/**
 * =============================================================================
 *  NODE.JS — LES STREAMS
 * =============================================================================
 *
 *  CONCEPT CLÉ :
 *  Sans Stream → tu charges TOUT en mémoire avant de traiter.
 *  Avec Stream  → tu traites morceau par morceau (chunk by chunk).
 *
 *  Analogie : un tuyau d'eau.
 *  - La source = Readable Stream  (l'eau qui entre)
 *  - Le robinet = Writable Stream  (l'eau qui sort)
 *  - Le filtre  = Transform Stream (transforme l'eau en chemin)
 *  - Le tuyau à double sens = Duplex Stream
 *
 *  Les 4 types :
 *  ┌──────────────┬───────────┬───────────┬──────────────────────────────┐
 *  │ Type         │ Lecture ? │ Écriture? │ Exemple                      │
 *  ├──────────────┼───────────┼───────────┼──────────────────────────────┤
 *  │ Readable     │    ✅     │    ❌     │ fs.createReadStream()        │
 *  │ Writable     │    ❌     │    ✅     │ fs.createWriteStream()       │
 *  │ Duplex       │    ✅     │    ✅     │ net.Socket (TCP)             │
 *  │ Transform    │    ✅     │    ✅     │ zlib.createGzip()            │
 *  └──────────────┴───────────┴───────────┴──────────────────────────────┘
 *
 *  Pour lancer ce fichier : node learn/02-streams.js
 * =============================================================================
 */

'use strict';

const { Readable, Writable, Duplex, Transform, pipeline } = require('node:stream');
const { promisify } = require('node:util');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const pipelineAsync = promisify(pipeline);

// Séparateur visuel pour la console
const section = (title) => console.log(`\n${'═'.repeat(60)}\n  ${title}\n${'═'.repeat(60)}`);
const log = (...args) => console.log(' ', ...args);


// =============================================================================
// 1. READABLE STREAM — Produire des données
// =============================================================================
section('1. READABLE STREAM — Produire des données');

/**
 * Un Readable émet des données que quelqu'un peut consommer.
 * Tu dois implémenter _read() : Node l'appelle quand le consommateur
 * est prêt à recevoir plus de données (backpressure automatique).
 */
class CounterStream extends Readable {
  constructor(options) {
    super(options);
    this._max = 5;
    this._current = 1;
  }

  // Node appelle _read() quand il a besoin de plus de données
  _read() {
    if (this._current <= this._max) {
      const chunk = `Nombre: ${this._current}\n`;
      this.push(chunk);        // envoie un morceau dans le stream
      this._current++;
    } else {
      this.push(null);         // null = signal de fin de stream (EOF)
    }
  }
}

const counter = new CounterStream();

// Mode "flowing" : les données arrivent automatiquement via l'événement 'data'
counter.on('data', (chunk) => log('[Readable] reçu chunk:', chunk.toString().trim()));
counter.on('end',  ()      => log('[Readable] stream terminé\n'));


// =============================================================================
// 2. WRITABLE STREAM — Consommer des données
// =============================================================================
section('2. WRITABLE STREAM — Consommer des données');

/**
 * Un Writable reçoit des données pour les stocker / envoyer.
 * Tu dois implémenter _write(chunk, encoding, callback).
 * callback() DOIT être appelé pour signaler que le chunk est traité
 * et que le prochain peut arriver (mécanisme de backpressure).
 */
class LoggerStream extends Writable {
  _write(chunk, encoding, callback) {
    // Simule un traitement asynchrone (ex: écriture en BDD)
    process.nextTick(() => {
      log('[Writable] écrit dans le logger:', chunk.toString().trim());
      callback(); // ← OBLIGATOIRE : autorise le prochain chunk
    });
  }
}

const logger = new LoggerStream();
logger.write('Ligne 1 — bonjour\n');
logger.write('Ligne 2 — monde\n');
logger.end('Ligne 3 — fin\n');  // end() écrit le dernier chunk puis ferme
logger.on('finish', () => log('[Writable] tous les chunks ont été écrits\n'));


// =============================================================================
// 3. TRANSFORM STREAM — Lire ET transformer
// =============================================================================
section('3. TRANSFORM STREAM — Lire ET transformer');

/**
 * Un Transform est à la fois Readable et Writable.
 * Il prend des données en entrée, les transforme, et les émet en sortie.
 * C'est le plus utilisé : compression, chiffrement, parsing CSV, etc.
 *
 * Implémente _transform(chunk, encoding, callback) pour traiter chaque chunk.
 */
class UpperCaseTransform extends Transform {
  _transform(chunk, encoding, callback) {
    const transformed = chunk.toString().toUpperCase();
    this.push(transformed);  // émet le chunk transformé vers la sortie
    callback();
  }

  // _flush() est appelé UNE FOIS à la fin, pour émettre d'éventuels restes
  _flush(callback) {
    this.push('\n[FIN DE TRANSFORMATION]\n');
    callback();
  }
}

const upper = new UpperCaseTransform();
upper.on('data', (chunk) => log('[Transform] résultat:', chunk.toString().trim()));
upper.write('hello node.js\n');
upper.write('les streams sont puissants\n');
upper.end();


// =============================================================================
// 4. DUPLEX STREAM — Lire ET écrire (indépendamment)
// =============================================================================
section('4. DUPLEX STREAM — Lire ET écrire (indépendamment)');

/**
 * Un Duplex est aussi Readable + Writable, MAIS les deux côtés sont
 * INDÉPENDANTS (contrairement au Transform où la sortie dépend de l'entrée).
 * Exemple concret : une socket TCP reçoit ET envoie des données librement.
 */
class EchoDuplex extends Duplex {
  constructor(options) {
    super(options);
    this._data = ['Ping 1', 'Ping 2', 'Ping 3', null]; // null = fin
    this._index = 0;
  }

  // Côté Readable : produit des données
  _read() {
    const item = this._data[this._index++];
    this.push(item); // null déclenche 'end'
  }

  // Côté Writable : consomme des données
  _write(chunk, encoding, callback) {
    log('[Duplex] reçu (write):', chunk.toString().trim());
    callback();
  }
}

const duplex = new EchoDuplex();
duplex.on('data', (chunk) => log('[Duplex] émis (read):', chunk.toString()));
duplex.write('Message vers le duplex');
duplex.end();


// =============================================================================
// 5. PIPE — Connecter des streams ensemble
// =============================================================================
section('5. PIPE — Connecter des streams (le tuyau)');

/**
 * .pipe() est la magie des streams : il connecte la SORTIE d'un Readable
 * à l'ENTRÉE d'un Writable, en gérant automatiquement la backpressure.
 *
 * readable.pipe(writable)
 * readable.pipe(transform).pipe(writable)   ← chaînage possible
 *
 * ⚠️  Problème de .pipe() : si une erreur survient au milieu, les autres
 *      streams NE SONT PAS fermés automatiquement → fuite mémoire.
 *      → Utilise pipeline() à la place (voir section suivante).
 */

// Exemple : Readable → Transform → Writable (tout en mémoire, pas de fichier)
const source = new Readable({
  read() {}
});

const shout = new Transform({
  transform(chunk, enc, cb) {
    cb(null, chunk.toString().toUpperCase() + '!!!');
  }
});

const sink = new Writable({
  write(chunk, enc, cb) {
    log('[pipe] résultat final:', chunk.toString());
    cb();
  }
});

source.pipe(shout).pipe(sink);
source.push('pipe is cool\n');
source.push(null); // EOF


// =============================================================================
// 6. PIPELINE — La bonne façon de connecter des streams
// =============================================================================
section('6. PIPELINE — Gestion propre des erreurs');

/**
 * pipeline() fait la même chose que pipe() MAIS :
 * ✅ Détruit automatiquement tous les streams si une erreur survient
 * ✅ Supporte les callbacks ET les Promises (via promisify)
 * ✅ C'est la méthode recommandée depuis Node.js 10+
 */
async function demonstratePipeline() {
  const tmpInput  = path.join(__dirname, '_tmp_input.txt');
  const tmpOutput = path.join(__dirname, '_tmp_output.gz');

  // Crée un fichier temporaire pour la démo
  fs.writeFileSync(tmpInput, 'Contenu à compresser avec gzip.\n'.repeat(100));

  try {
    await pipelineAsync(
      fs.createReadStream(tmpInput),          // 1. Lit le fichier
      zlib.createGzip(),                      // 2. Compresse (Transform built-in)
      fs.createWriteStream(tmpOutput)         // 3. Écrit le fichier .gz
    );

    const originalSize = fs.statSync(tmpInput).size;
    const compressedSize = fs.statSync(tmpOutput).size;
    log(`[pipeline] fichier original  : ${originalSize} octets`);
    log(`[pipeline] fichier compressé : ${compressedSize} octets`);
    log(`[pipeline] ratio compression : ${((1 - compressedSize / originalSize) * 100).toFixed(1)}%`);
  } finally {
    // Nettoyage
    fs.unlinkSync(tmpInput);
    fs.unlinkSync(tmpOutput);
    log('[pipeline] fichiers temporaires supprimés');
  }
}


// =============================================================================
// 7. CAS CONCRET — Parser un gros CSV ligne par ligne (Transform)
// =============================================================================
section('7. CAS CONCRET — Parser CSV avec un Transform');

/**
 * Problème réel : tu as un CSV de 2 Go à traiter.
 * Sans stream : fs.readFileSync → OutOfMemory 💀
 * Avec stream : chaque ligne est traitée puis libérée de la mémoire ✅
 *
 * Ce Transform recolle les chunks en lignes complètes (les chunks peuvent
 * couper une ligne en plein milieu !).
 */
class LineTransform extends Transform {
  constructor(options) {
    super({ ...options, objectMode: true }); // objectMode = émet des objets JS
    this._buffer = '';
    this._lineNumber = 0;
  }

  _transform(chunk, encoding, callback) {
    this._buffer += chunk.toString();
    const lines = this._buffer.split('\n');

    // La dernière partie peut être incomplète → on la garde en buffer
    this._buffer = lines.pop();

    for (const line of lines) {
      if (line.trim() === '' || this._lineNumber === 0) {
        this._lineNumber++;
        continue; // ignore header et lignes vides
      }

      const [name, activity, count] = line.split(',');
      this.push({ name: name?.trim(), activity: activity?.trim(), count: parseInt(count) });
      this._lineNumber++;
    }
    callback();
  }

  _flush(callback) {
    // Traite la dernière ligne sans \n
    if (this._buffer.trim()) {
      const [name, activity, count] = this._buffer.split(',');
      this.push({ name: name?.trim(), activity: activity?.trim(), count: parseInt(count) });
    }
    callback();
  }
}

// Simule un CSV en streaming (d'habitude ce serait un gros fichier)
const csvSource = new Readable({ read() {} });
const csvParser = new LineTransform();
const csvSink   = new Writable({
  objectMode: true,
  write(row, enc, cb) {
    log(`[CSV] Utilisateur: ${row.name.padEnd(10)} | ${row.activity.padEnd(15)} | ${row.count} fois`);
    cb();
  }
});

csvSource.pipe(csvParser).pipe(csvSink);

// Simule des chunks arrivant "coupés" au mauvais endroit
csvSource.push('name,activity,count\nAlice,PushEvent,');
csvSource.push('12\nBob,IssueComment');
csvSource.push('Event,7\nCharlie,PullRequestEvent,3\n');
csvSource.push(null);


// =============================================================================
// 8. BACKPRESSURE — Le mécanisme de contrôle de flux
// =============================================================================
section('8. BACKPRESSURE — Ne pas noyer le consommateur');

/**
 * PROBLÈME : si le Readable produit PLUS VITE que le Writable consomme,
 * les données s'accumulent en RAM → crash potentiel.
 *
 * SOLUTION : la backpressure.
 * writable.write() retourne FALSE quand son buffer interne est plein.
 * → tu dois arrêter de lire jusqu'à l'événement 'drain'.
 *
 * Bonne nouvelle : pipe() et pipeline() gèrent ça AUTOMATIQUEMENT.
 * Tu n'as à t'en soucier que si tu gères des streams manuellement.
 */

const fastProducer = new Readable({ read() {} });
const slowConsumer = new Writable({
  highWaterMark: 2, // buffer max = 2 chunks (normalement 16KB par défaut)
  write(chunk, enc, callback) {
    // Simule un traitement lent (100ms par chunk)
    setTimeout(() => {
      log('[backpressure] traité:', chunk.toString().trim());
      callback();
    }, 100);
  }
});

// Gestion manuelle de la backpressure
let paused = false;
fastProducer.on('data', (chunk) => {
  const canContinue = slowConsumer.write(chunk);
  if (!canContinue && !paused) {
    paused = true;
    fastProducer.pause(); // stop ! le consommateur est plein
    log('[backpressure] ⏸  producteur mis en pause (buffer plein)');
    slowConsumer.once('drain', () => {
      paused = false;
      fastProducer.resume(); // buffer vidé, on peut reprendre
      log('[backpressure] ▶  producteur repris (buffer vidé)');
    });
  }
});

fastProducer.push('chunk A\n');
fastProducer.push('chunk B\n');
fastProducer.push('chunk C\n');
fastProducer.push('chunk D\n');
fastProducer.push(null);


// =============================================================================
// LANCEMENT DE LA DÉMO ASYNC (pipeline)
// =============================================================================
setTimeout(async () => {
  await demonstratePipeline().catch(console.error);
  section('RÉSUMÉ');
  log('Readable  → source de données  (ex: fichier, HTTP, BDD)');
  log('Writable  → destination         (ex: fichier, réseau, process)');
  log('Transform → filtre/convertisseur (ex: gzip, chiffrement, parsing)');
  log('Duplex    → bidirectionnel indépendant (ex: socket TCP)');
  log('');
  log('Règles d\'or :');
  log('  1. Toujours utiliser pipeline() plutôt que pipe()');
  log('  2. Toujours appeler callback() dans _write() et _transform()');
  log('  3. Toujours émettre null pour signaler la fin d\'un Readable');
  log('  4. highWaterMark contrôle la taille du buffer interne');
  log('');
}, 1500);
