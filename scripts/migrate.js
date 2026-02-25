#!/usr/bin/env node
'use strict';

// ══════════════════════════════════════════════════════════════════════
// SCRIPT — migrate.js
//
// Crée les tables PostgreSQL si elles n'existent pas encore.
// Idempotent : peut être relancé autant de fois que nécessaire
// (CREATE TABLE IF NOT EXISTS + CREATE INDEX IF NOT EXISTS).
//
// Usage : node scripts/migrate.js
//
// Variables d'environnement requises :
//   DATABASE_URL=postgresql://user:password@localhost:5432/github_activity
//   (ou les variables séparées : PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE)
// ══════════════════════════════════════════════════════════════════════

require('dotenv').config();

const { Pool } = require('pg');
const fs       = require('node:fs');
const path     = require('node:path');

const SCHEMA_PATH = path.join(__dirname, '../src/infrastructure/db/schema.sql');

async function migrate() {
  if (!process.env.DATABASE_URL && !process.env.PGHOST) {
    console.error('❌  Aucune connexion PostgreSQL configurée.');
    console.error('   Crée un fichier .env à la racine du projet :');
    console.error('   DATABASE_URL=postgresql://user:password@localhost:5432/github_activity');
    process.exit(1);
  }

  const pool = new Pool(
    process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL }
      : undefined  // pg lit PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE automatiquement
  );

  const client = await pool.connect();

  try {
    console.log('🔌  Connexion à PostgreSQL...');
    const { rows } = await client.query('SELECT current_database(), current_user, version()');
    const info = rows[0];
    console.log(`✅  Connecté à "${info.current_database}" en tant que "${info.current_user}"`);
    console.log(`    ${info.version.split(',')[0]}`);

    console.log('\n📦  Application du schéma...');
    const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    await client.query(sql);

    // Vérifie que les tables ont bien été créées
    const { rows: tables } = await client.query(`
      SELECT table_name
      FROM   information_schema.tables
      WHERE  table_schema = 'public'
        AND  table_name IN ('users', 'activity_history')
      ORDER  BY table_name
    `);

    console.log('\n📋  Tables présentes :');
    tables.forEach(t => console.log(`   ✅  ${t.table_name}`));

    console.log('\n🎉  Migration terminée avec succès !');

  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(err => {
  console.error('\n❌  Erreur de migration :', err.message);
  process.exit(1);
});
