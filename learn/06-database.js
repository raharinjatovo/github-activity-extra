/**
 * =============================================================================
 *  NODE.JS — UNE VRAIE BASE DE DONNÉES
 * =============================================================================
 *
 *  Ce fichier explique les concepts clés de la persistance de données,
 *  illustrés avec une vraie intégration dans le projet github-activity.
 *
 *  POURQUOI une BDD ?
 *  Actuellement le projet stocke tout en mémoire → tout disparaît à chaque exécution.
 *  Une BDD ajoute : historique, recherche, statistiques, partage entre instances.
 *
 *  LES CHOIX COURANTS AVEC NODE.JS :
 *
 *  ┌──────────────┬────────────────────────────────────────────────────────┐
 *  │ Base         │ Quand l'utiliser                                       │
 *  ├──────────────┼────────────────────────────────────────────────────────┤
 *  │ SQLite       │ CLI, apps desktop, tests, petits projets (pas de server)│
 *  │ MongoDB      │ Données flexibles (JSON), prototype rapide, scale-out  │
 *  │ PostgreSQL   │ Données relationnelles, typage fort, production sérieuse│
 *  │ Redis        │ Cache, sessions, pub/sub temps réel                    │
 *  └──────────────┴────────────────────────────────────────────────────────┘
 *
 *  Dans ce projet on simule une BDD avec un fichier JSON pour ne pas avoir
 *  de dépendances externes, mais les PATTERNS sont identiques avec Mongoose
 *  ou Prisma.
 *
 *  Pour lancer ce fichier : node learn/06-database.js
 * =============================================================================
 */

'use strict';

const fs   = require('node:fs/promises');
const path = require('node:path');
const os   = require('node:os');

const section = (title) => console.log(`\n${'═'.repeat(60)}\n  ${title}\n${'═'.repeat(60)}`);
const log = (...args) => console.log(' ', ...args);

const DB_PATH = path.join(os.tmpdir(), 'github-activity-learn-db.json');


// =============================================================================
// 1. LES CONCEPTS FONDAMENTAUX : CRUD
// =============================================================================
section('1. CRUD — Les 4 opérations fondamentales');

/**
 * Toute interaction avec une BDD se résume à 4 opérations :
 *
 *  C — Create  → INSERT / POST   → créer un enregistrement
 *  R — Read    → SELECT / GET    → lire des données
 *  U — Update  → UPDATE / PATCH  → modifier un enregistrement
 *  D — Delete  → DELETE          → supprimer un enregistrement
 *
 * Que tu utilises MongoDB, PostgreSQL, ou SQLite,
 * ces 4 opérations existent TOUJOURS.
 */
log('CRUD = Create, Read, Update, Delete');
log('Toute BDD expose ces 4 opérations sous une forme ou une autre.');


// =============================================================================
// 2. REPOSITORY PATTERN — Le pont entre la BDD et l'app
// =============================================================================
section('2. Repository Pattern — Déjà dans ce projet !');

/**
 * Tu l'as DÉJÀ dans ton projet : GitHubActivityRepository.
 * Le Repository Pattern consiste à encapsuler TOUT l'accès aux données
 * derrière une interface → le reste de l'app ne sait pas si c'est
 * une API REST, MongoDB, SQLite, ou un fichier JSON.
 *
 * C'est l'implémentation du port IActivityRepository du domaine.
 *
 * Pour ajouter MongoDB demain :
 * 1. Créer MongoActivityRepository qui implémente IActivityRepository
 * 2. Changer UNE ligne dans config/container.js
 * 3. Zéro autre changement → Clean Architecture ✅
 */
log('IActivityRepository (port)  ← interface définie dans le domaine');
log('GitHubActivityRepository    ← implémentation API REST');
log('JsonFileDatabase            ← implémentation fichier JSON (ce fichier)');
log('MongoActivityRepository     ← implémentation MongoDB (à ajouter)');
log('PrismaActivityRepository    ← implémentation PostgreSQL via Prisma');


// =============================================================================
// 3. NOTRE JSONFILEDATABASE — Un vrai exemple de persistance
// =============================================================================
section('3. JsonFileDatabase — Persistance sur disque');

/**
 * Voici la même classe que dans src/infrastructure/db/JsonFileDatabase.js
 * Expliquée en détail ici.
 */
class JsonFileDatabase {
  #filePath;
  #data;

  constructor(filePath) {
    this.#filePath = filePath;
    this.#data = null; // lazy loading : on ne lit le fichier qu'au premier accès
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PRIVATE : Charger / Sauvegarder
  // ──────────────────────────────────────────────────────────────────────────

  async #load() {
    if (this.#data !== null) return; // déjà chargé (cache mémoire)
    try {
      const raw = await fs.readFile(this.#filePath, 'utf8');
      this.#data = JSON.parse(raw);
    } catch {
      // Fichier absent ou corrompu → on démarre avec une structure vide
      this.#data = { users: {}, queries: [] };
    }
  }

  async #save() {
    await fs.mkdir(path.dirname(this.#filePath), { recursive: true });
    await fs.writeFile(this.#filePath, JSON.stringify(this.#data, null, 2), 'utf8');
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PUBLIC : API CRUD
  // ──────────────────────────────────────────────────────────────────────────

  /** CREATE — Sauvegarde l'activité d'un utilisateur */
  async saveUserActivity(username, events) {
    await this.#load();

    this.#data.users[username] = {
      username,
      events,
      savedAt  : new Date().toISOString(),
      count    : events.length,
    };

    // Log de la requête effectuée (audit trail)
    this.#data.queries.push({
      type      : 'fetch',
      username,
      timestamp : new Date().toISOString(),
      count     : events.length,
    });

    await this.#save();
    return this.#data.users[username];
  }

  /** READ — Récupère l'activité sauvegardée d'un utilisateur */
  async getUserActivity(username) {
    await this.#load();
    return this.#data.users[username] ?? null;
  }

  /** READ — Tous les utilisateurs */
  async getAllUsers() {
    await this.#load();
    return Object.values(this.#data.users);
  }

  /** READ — Historique des requêtes avec filtrage */
  async getQueryHistory({ limit = 10, username = null } = {}) {
    await this.#load();
    let queries = [...this.#data.queries].reverse(); // plus récent en premier
    if (username) queries = queries.filter(q => q.username === username);
    return queries.slice(0, limit);
  }

  /** UPDATE — Met à jour une donnée existante */
  async updateUserActivity(username, events) {
    await this.#load();
    if (!this.#data.users[username]) {
      throw new Error(`Utilisateur "${username}" non trouvé dans la BDD`);
    }
    this.#data.users[username].events  = events;
    this.#data.users[username].savedAt = new Date().toISOString();
    this.#data.users[username].count   = events.length;
    await this.#save();
  }

  /** DELETE — Supprime un utilisateur de la BDD */
  async deleteUser(username) {
    await this.#load();
    if (!this.#data.users[username]) return false;
    delete this.#data.users[username];
    await this.#save();
    return true;
  }

  /** Stats — Exemple de requête d'agrégation */
  async getStats() {
    await this.#load();
    const users   = Object.values(this.#data.users);
    const queries = this.#data.queries;
    return {
      totalUsers   : users.length,
      totalQueries : queries.length,
      totalEvents  : users.reduce((sum, u) => sum + u.count, 0),
      avgEvents    : users.length ? Math.round(users.reduce((s, u) => s + u.count, 0) / users.length) : 0,
    };
  }
}


// =============================================================================
// 4. DÉMONSTRATION DU CRUD
// =============================================================================
async function demonstrateCRUD() {
  section('4. Démonstration CRUD avec JsonFileDatabase');

  const db = new JsonFileDatabase(DB_PATH);

  // Données simulées
  const fakeEvents = [
    { type: 'PushEvent',        repo: 'torvalds/linux',    date: '2026-01-15' },
    { type: 'IssueCommentEvent',repo: 'torvalds/linux',    date: '2026-01-14' },
    { type: 'PullRequestEvent', repo: 'gregkh/linux-stable',date: '2026-01-13' },
  ];

  // ── CREATE ──────────────────────────────────────────────────────────
  log('\n[CREATE] Sauvegarde de l\'activité de torvalds...');
  const saved = await db.saveUserActivity('torvalds', fakeEvents);
  log('  Sauvegardé :', JSON.stringify({ username: saved.username, count: saved.count, savedAt: saved.savedAt }));

  await db.saveUserActivity('gvanrossum', [
    { type: 'CreateEvent', repo: 'python/cpython', date: '2026-01-10' },
  ]);
  log('  Sauvegardé : gvanrossum (1 événement)');

  // ── READ ─────────────────────────────────────────────────────────────
  log('\n[READ] Récupération de l\'activité de torvalds...');
  const fetched = await db.getUserActivity('torvalds');
  log('  Trouvé :', fetched.count, 'événements, sauvegardés à', fetched.savedAt);

  log('\n[READ] Tous les utilisateurs...');
  const allUsers = await db.getAllUsers();
  allUsers.forEach(u => log(`  ${u.username.padEnd(15)} → ${u.count} événements`));

  // ── UPDATE ────────────────────────────────────────────────────────────
  log('\n[UPDATE] Mise à jour de torvalds...');
  const moreEvents = [...fakeEvents, { type: 'WatchEvent', repo: 'rust-lang/rust', date: '2026-01-16' }];
  await db.updateUserActivity('torvalds', moreEvents);
  const updated = await db.getUserActivity('torvalds');
  log('  Mis à jour :', updated.count, 'événements (était 3)');

  // ── QUERY HISTORY ─────────────────────────────────────────────────────
  log('\n[READ] Historique des requêtes...');
  const history = await db.getQueryHistory({ limit: 5 });
  history.forEach(q => log(`  ${q.timestamp} | ${q.username} | ${q.count} events`));

  // ── STATS ────────────────────────────────────────────────────────────
  log('\n[AGGREGATE] Statistiques...');
  const stats = await db.getStats();
  log('  ', JSON.stringify(stats, null, 2).replace(/\n/g, '\n   '));

  // ── DELETE ────────────────────────────────────────────────────────────
  log('\n[DELETE] Suppression de gvanrossum...');
  const deleted = await db.deleteUser('gvanrossum');
  log('  Supprimé :', deleted);
  log('  Utilisateurs restants :', (await db.getAllUsers()).map(u => u.username));

  // Nettoyage
  await fs.unlink(DB_PATH).catch(() => {});
}


// =============================================================================
// 5. COMMENT ÇA SE COMPARE AVEC MONGODB ET PRISMA
// =============================================================================
function compareDatabases() {
  section('5. Comparaison MongoDB vs Prisma vs notre JsonFileDatabase');

  log('Notre JsonFileDatabase (ce fichier) :');
  log('  await db.saveUserActivity("torvalds", events)');
  log('  await db.getUserActivity("torvalds")');
  log('');

  log('MongoDB avec Mongoose (même interface, vraie BDD réseau) :');
  log('  const schema = new mongoose.Schema({ username: String, events: Array })');
  log('  const User   = mongoose.model("User", schema)');
  log('  await User.create({ username: "torvalds", events })');
  log('  await User.findOne({ username: "torvalds" })');
  log('  await User.updateOne({ username }, { events })');
  log('  await User.deleteOne({ username: "torvalds" })');
  log('');

  log('PostgreSQL avec Prisma (typé, relationnel) :');
  log('  // schema.prisma :');
  log('  // model User { id Int @id, username String @unique, events Json }');
  log('  await prisma.user.create({ data: { username: "torvalds", events } })');
  log('  await prisma.user.findUnique({ where: { username: "torvalds" } })');
  log('  await prisma.user.update({ where: { username }, data: { events } })');
  log('  await prisma.user.delete({ where: { username: "torvalds" } })');
  log('');

  log('La FORME est similaire, car tous implémentent le même Repository Pattern.');
  log('Pour passer de JsonFileDatabase à MongoDB dans ce projet :');
  log('  1. npm install mongoose');
  log('  2. Créer src/infrastructure/db/MongoActivityRepository.js');
  log('  3. Changer UNE ligne dans config/container.js');
  log('  → Le reste du code NE CHANGE PAS (Clean Architecture)');
}


// =============================================================================
// ORCHESTRATION
// =============================================================================
(async () => {
  await demonstrateCRUD();
  compareDatabases();

  section('RÉSUMÉ');
  log('Repository Pattern   → encapsule tout accès aux données');
  log('CRUD                 → Create, Read, Update, Delete');
  log('Clean Architecture   → swap de BDD = 1 fichier à créer + 1 ligne à changer');
  log('Lazy loading         → ne charge les données qu\'au premier accès (#load)');
  log('Audit trail          → log toutes les requêtes pour debug et stats');
  log('');
  log('Dans le projet :');
  log('  src/infrastructure/db/JsonFileDatabase.js');
  log('  → remplace le stockage en mémoire par une persistance sur disque');
  log('  → intégré dans config/container.js comme deuxième repository');
})();
