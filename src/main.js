#!/usr/bin/env node
'use strict';

// ══════════════════════════════════════════════════════════════════════
// ENTRY POINT — main.js
//
// This file is kept as minimal as possible.
// It delegates immediately to the container and controller.
// No business logic lives here.
// ══════════════════════════════════════════════════════════════════════

const { createContainer } = require('../config/container');

async function main() {
  const { controller, db, getPendingSave } = createContainer();
  const success = await controller.handle(process.argv.slice(2));

  // 1. Attend la promesse de sauvegarde BDD lancée par le listener EventBus.
  //    Sans ce await, pool.end() se termine avant que la requête SQL parte.
  if (getPendingSave) {
    await getPendingSave()?.catch(() => {});
  }

  // 2. Ferme proprement le pool pg (draine les dernières connexions).
  if (db && typeof db.disconnect === 'function') {
    await db.disconnect().catch(() => {});
  }

  process.exit(success ? 0 : 1);
}

main();
