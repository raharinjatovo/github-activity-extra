/**
 * =============================================================================
 *  NODE.JS — LE SYSTÈME DE FICHIERS (fs) EN DÉTAIL
 * =============================================================================
 *
 *  fs est l'un des modules les plus utilisés en Node.js.
 *  Il expose 3 styles d'API pour chaque opération :
 *
 *  ┌──────────────────────┬────────────────────────────────┬──────────────┐
 *  │ Style                │ Exemple                        │ Bloque ?     │
 *  ├──────────────────────┼────────────────────────────────┼──────────────┤
 *  │ Synchrone            │ fs.readFileSync()              │ OUI ❌       │
 *  │ Callback             │ fs.readFile(path, cb)          │ non ✅       │
 *  │ Promise (fs/promises)│ await fs.readFile(path)        │ non ✅       │
 *  └──────────────────────┴────────────────────────────────┴──────────────┘
 *
 *  Règle : utilise TOUJOURS les Promises (fs/promises) ou les callbacks.
 *  Les versions Sync bloquent la boucle d'événements → serveur gelé.
 *  Exception : au démarrage de l'app (initialisation), le Sync est ok.
 *
 *  Pour lancer ce fichier : node learn/04-fs.js
 * =============================================================================
 */

'use strict';

const fs   = require('node:fs/promises'); // version Promise — la bonne pratique
const fsSync = require('node:fs');        // version sync — pour l'init uniquement
const path = require('node:path');
const os   = require('node:os');

const section = (title) => console.log(`\n${'═'.repeat(60)}\n  ${title}\n${'═'.repeat(60)}`);
const log = (...args) => console.log(' ', ...args);

// Répertoire de travail pour nos démos (répertoire temporaire système)
const TMP = path.join(os.tmpdir(), 'node-learn-fs');


// =============================================================================
// SETUP — Créer le répertoire de travail
// =============================================================================
async function setup() {
  await fs.mkdir(TMP, { recursive: true }); // recursive: true = pas d'erreur si déjà existant
}


// =============================================================================
// 1. LIRE ET ÉCRIRE DES FICHIERS
// =============================================================================
async function demo1_readWrite() {
  section('1. LIRE ET ÉCRIRE');

  const filePath = path.join(TMP, 'demo.txt');

  // ── Écriture ────────────────────────────────────────────────────────
  await fs.writeFile(filePath, 'Ligne 1\nLigne 2\nLigne 3\n', 'utf8');
  log('[writeFile] écrit dans', filePath);

  // ── Lecture complète ────────────────────────────────────────────────
  const content = await fs.readFile(filePath, 'utf8');
  log('[readFile] contenu :\n  ', content.replace(/\n/g, '\n   '));

  // ── Ajout à la fin (append) ─────────────────────────────────────────
  await fs.appendFile(filePath, 'Ligne 4 — ajoutée\n', 'utf8');
  log('[appendFile] ligne ajoutée');

  // ── Lire uniquement les métadonnées (stat) ──────────────────────────
  const stat = await fs.stat(filePath);
  log(`[stat] taille: ${stat.size} octets | modifié: ${stat.mtime.toLocaleTimeString()}`);
  log(`[stat] est un fichier: ${stat.isFile()} | est un dossier: ${stat.isDirectory()}`);
}


// =============================================================================
// 2. MANIPULER LES CHEMINS AVEC path
// =============================================================================
function demo2_path() {
  section('2. MODULE path — Manipuler les chemins');

  /**
   * Ne JAMAIS construire des chemins à la main avec des /  ou \.
   * path gère les différences Windows (\) vs Unix (/) automatiquement.
   */
  const p = '/projets/github-activity/src/main.js';

  log('path.dirname()   :', path.dirname(p));    // /projets/github-activity/src
  log('path.basename()  :', path.basename(p));   // main.js
  log('path.extname()   :', path.extname(p));    // .js
  log('path.basename() sans ext:', path.basename(p, '.js')); // main

  // path.join() — colle des segments de chemin correctement
  const joined = path.join('/projets', 'github-activity', 'src', 'main.js');
  log('path.join()      :', joined);

  // path.resolve() — résout un chemin absolu depuis le cwd ou une base
  const resolved = path.resolve('src', 'main.js');
  log('path.resolve()   :', resolved);

  // path.relative() — chemin relatif entre deux chemins absolus
  const rel = path.relative('/projets/github-activity', '/projets/github-activity/src/main.js');
  log('path.relative()  :', rel);

  // path.parse() — décompose un chemin en objet
  const parsed = path.parse('/projets/github-activity/src/main.js');
  log('path.parse()     :', JSON.stringify(parsed));

  // __dirname et __filename — disponibles dans tout fichier CommonJS
  log('__dirname        :', __dirname);
  log('__filename       :', __filename);
}


// =============================================================================
// 3. OPÉRATIONS SUR LES RÉPERTOIRES
// =============================================================================
async function demo3_directories() {
  section('3. RÉPERTOIRES — mkdir, readdir, rm');

  const dir = path.join(TMP, 'sous-dossier', 'profond');

  // mkdir avec recursive crée toute l'arborescence
  await fs.mkdir(dir, { recursive: true });
  log('[mkdir] créé :', dir);

  // Créer quelques fichiers dans ce dossier
  await fs.writeFile(path.join(dir, 'a.json'), '{"a":1}');
  await fs.writeFile(path.join(dir, 'b.json'), '{"b":2}');
  await fs.writeFile(path.join(dir, 'c.txt'),  'texte');

  // readdir — liste les enfants directs
  const children = await fs.readdir(dir);
  log('[readdir] fichiers :', children);

  // readdir avec withFileTypes — obtient le type directement
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const type = entry.isFile() ? 'fichier' : entry.isDirectory() ? 'dossier' : 'autre';
    log(`  ${type.padEnd(8)} : ${entry.name}`);
  }

  // rm avec recursive — supprime un dossier entier (équivalent rm -rf)
  await fs.rm(path.join(TMP, 'sous-dossier'), { recursive: true });
  log('[rm] dossier supprimé');
}


// =============================================================================
// 4. COPIER, RENOMMER, SUPPRIMER
// =============================================================================
async function demo4_fileOps() {
  section('4. COPIER / RENOMMER / SUPPRIMER');

  const src  = path.join(TMP, 'source.txt');
  const dest = path.join(TMP, 'destination.txt');
  const move = path.join(TMP, 'deplace.txt');

  await fs.writeFile(src, 'contenu original', 'utf8');

  // Copier
  await fs.copyFile(src, dest);
  log('[copyFile]', src, '→', dest);

  // Renommer / Déplacer
  await fs.rename(dest, move);
  log('[rename/move]', dest, '→', move);

  // Vérifier l'existence (access remplace existsSync)
  try {
    await fs.access(src);   // ne throw pas = le fichier existe
    log('[access] src existe');
  } catch {
    log('[access] src n\'existe pas');
  }

  // Supprimer un fichier
  await fs.unlink(src);
  await fs.unlink(move);
  log('[unlink] fichiers supprimés');
}


// =============================================================================
// 5. fs.watch — Surveiller les changements
// =============================================================================
async function demo5_watch() {
  section('5. fs.watch — Surveiller les changements de fichiers');

  /**
   * fs.watch() observe un fichier ou dossier et déclenche un callback
   * à chaque modification. Utilisé dans :
   *   - nodemon (redémarre le serveur au changement de code)
   *   - hot-reload (recharge le navigateur)
   *   - systèmes de build (webpack, vite, tsc --watch)
   */
  const watched = path.join(TMP, 'watched.txt');
  await fs.writeFile(watched, 'initial', 'utf8');

  let changeCount = 0;

  const watcher = fsSync.watch(watched, (eventType, filename) => {
    changeCount++;
    log(`[watch] événement "${eventType}" sur "${filename}" (changement #${changeCount})`);
  });

  // Simule 3 modifications avec délai
  for (let i = 1; i <= 3; i++) {
    await new Promise(resolve => setTimeout(resolve, 80));
    await fs.writeFile(watched, `modification ${i}`, 'utf8');
  }

  // Attend que les events soient reçus, puis ferme le watcher
  await new Promise(resolve => setTimeout(resolve, 200));
  watcher.close();
  log('[watch] watcher fermé');

  await fs.unlink(watched);
}


// =============================================================================
// 6. CAS CONCRET — Lire / Écrire des fichiers de configuration JSON
// =============================================================================
async function demo6_jsonConfig() {
  section('6. CAS CONCRET — Fichiers de configuration JSON');

  /**
   * Cas ultra-courant en CLI : lire un fichier de config,
   * le modifier, le sauvegarder.
   *
   * C'est exactement ce qu'on utilise dans le projet pour le cache :
   *   See → src/infrastructure/cache/FileCacheRepository.js
   */
  const configPath = path.join(TMP, 'config.json');

  // Lire la config (ou utiliser les defaults si elle n'existe pas)
  async function readConfig(filePath, defaults) {
    try {
      await fs.access(filePath);  // vérifie l'existence
      const raw = await fs.readFile(filePath, 'utf8');
      return { ...defaults, ...JSON.parse(raw) };  // merge avec les defaults
    } catch {
      return defaults;  // fichier absent → retourne les defaults
    }
  }

  // Écrire la config (avec formatage lisible humain)
  async function writeConfig(filePath, data) {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });  // crée le dossier si nécessaire
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  const defaults = { theme: 'dark', limit: 30, cache: true };
  let config = await readConfig(configPath, defaults);
  log('[config] chargée :', config);

  // Modifie et sauvegarde
  config.limit = 50;
  config.lastUpdated = new Date().toISOString();
  await writeConfig(configPath, config);
  log('[config] sauvegardée');

  // Relit pour vérifier
  const reloaded = await readConfig(configPath, defaults);
  log('[config] rechargée :', reloaded);

  await fs.unlink(configPath);
}


// =============================================================================
// 7. Sync vs Async — Quand utiliser chacun ?
// =============================================================================
function demo7_syncVsAsync() {
  section('7. Sync vs Async — La règle');

  log('Synchrone (bloque la boucle) :');
  log('  ✅ OK au démarrage : lire config, charger des fichiers statiques');
  log('  ❌ JAMAIS dans un serveur HTTP, handler d\'événement, ou boucle');
  log('');
  log('Exemple correct :');
  log('  // Au démarrage (avant que le serveur écoute)');
  log('  const config = JSON.parse(fs.readFileSync("config.json", "utf8"));');
  log('');
  log('  // ❌ Dans un handler HTTP → gèle TOUS les utilisateurs pendant l\'opération');
  log('  app.get("/data", (req, res) => {');
  log('    const data = fs.readFileSync("big.json"); // BLOQUE le serveur !');
  log('  });');
  log('');
  log('  // ✅ Correct dans un server handler');
  log('  app.get("/data", async (req, res) => {');
  log('    const data = await fs.readFile("big.json"); // ne bloque pas');
  log('    res.send(data);');
  log('  });');
}


// =============================================================================
// ORCHESTRATION
// =============================================================================
(async () => {
  await setup();
  await demo1_readWrite();
  demo2_path();
  await demo3_directories();
  await demo4_fileOps();
  await demo5_watch();
  await demo6_jsonConfig();
  demo7_syncVsAsync();

  // Nettoyage final
  await fs.rm(TMP, { recursive: true, force: true });

  section('RÉSUMÉ');
  log('fs/promises          → toujours préférer aux callbacks et Sync');
  log('path.join/resolve    → ne jamais concaténer des chemins manuellement');
  log('fs.stat              → métadonnées (taille, date, type)');
  log('fs.watch             → surveiller les changements en temps réel');
  log('fs.access            → vérifier l\'existence sans lire le fichier');
  log('fs.mkdir recursive   → crée toute l\'arborescence en une fois');
  log('');
  log('Dans le projet :');
  log('  src/infrastructure/cache/FileCacheRepository.js');
  log('  → cache les réponses GitHub sur disque (évite les requêtes répétées)');
})();
