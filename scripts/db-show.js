#!/usr/bin/env node
'use strict';

// ══════════════════════════════════════════════════════════════════════
// SCRIPT — db-show.js
//
// Affiche toutes les données présentes dans PostgreSQL :
//   - Statistiques globales
//   - Table users      (dernière activité par utilisateur)
//   - Table activity_history (historique de toutes les requêtes)
//
// Usage : node scripts/db-show.js
//         node scripts/db-show.js --user torvalds   (filtre par user)
//         node scripts/db-show.js --limit 5         (limite l'historique)
// ══════════════════════════════════════════════════════════════════════

require('dotenv').config();
const PostgresDatabase = require('../src/infrastructure/db/PostgresDatabase');

const SEP  = '─'.repeat(64);
const SEP2 = '═'.repeat(64);

// ── Parse des arguments CLI ────────────────────────────────────────────
const args    = process.argv.slice(2);
const userArg = args[args.indexOf('--user')   + 1] ?? null;
const limit   = parseInt(args[args.indexOf('--limit') + 1]) || 20;

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('❌  DATABASE_URL manquant. Crée un fichier .env à la racine.');
    process.exit(1);
  }

  const db = new PostgresDatabase(process.env.DATABASE_URL);

  try {
    // ── Statistiques globales ──────────────────────────────────────────
    console.log(`\n${SEP2}`);
    console.log('  📊  STATISTIQUES GLOBALES');
    console.log(SEP2);

    const stats = await db.getStats();
    console.log(`  Utilisateurs connus  : ${stats.totalUsers}`);
    console.log(`  Requêtes effectuées  : ${stats.totalQueries}`);
    console.log(`  Événements indexés   : ${stats.totalEvents}`);
    console.log(`  Moy. événements/user : ${stats.avgEvents}`);

    if (stats.topUsers?.length) {
      console.log(`\n  Top utilisateurs :`);
      stats.topUsers.forEach((u, i) =>
        console.log(`    ${i + 1}. ${u.username.padEnd(20)} ${u.count} événements`)
      );
    }

    // ── Table users ────────────────────────────────────────────────────
    console.log(`\n${SEP2}`);
    console.log('  👤  TABLE users — Dernière activité connue');
    console.log(SEP2);

    const users = userArg
      ? await db.searchUsers(userArg)
      : (await db.getKnownUsers()).length
          ? await db.searchUsers('')   // tous
          : [];

    if (!users.length) {
      console.log('  (aucun utilisateur en base)');
    } else {
      console.log(`  ${'username'.padEnd(20)} ${'count'.padStart(6)}  ${'saved_at'.padEnd(28)}  event_types`);
      console.log(`  ${SEP}`);
      users.forEach(u => {
        const date   = new Date(u.saved_at).toLocaleString('fr-FR');
        const types  = u.event_types
          ? Object.entries(u.event_types).map(([k, v]) => `${k}:${v}`).join(', ')
          : '—';
        console.log(`  ${u.username.padEnd(20)} ${String(u.count).padStart(6)}  ${date.padEnd(28)}  ${types}`);
      });
    }

    // ── Table activity_history ─────────────────────────────────────────
    console.log(`\n${SEP2}`);
    console.log(`  📋  TABLE activity_history — ${userArg ? `user: ${userArg}  ` : ''}(${limit} dernières entrées)`);
    console.log(SEP2);

    const history = await db.getHistory({ limit, username: userArg });

    if (!history.length) {
      console.log('  (aucune entrée dans l\'historique)');
    } else {
      console.log(`  ${'id'.padStart(5)}  ${'username'.padEnd(20)} ${'count'.padStart(6)}  ${'source'.padEnd(6)}  queried_at`);
      console.log(`  ${SEP}`);
      history.forEach(h => {
        const date = new Date(h.queried_at).toLocaleString('fr-FR');
        console.log(`  ${String(h.id).padStart(5)}  ${h.username.padEnd(20)} ${String(h.count).padStart(6)}  ${h.source.padEnd(6)}  ${date}`);
      });
    }

    console.log(`\n${SEP2}\n`);

  } finally {
    await db.disconnect();
  }
}

main().catch(err => {
  console.error('\n❌  Erreur :', err.message);
  process.exit(1);
});
