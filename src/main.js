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
  const { controller } = createContainer();
  const success        = await controller.handle(process.argv.slice(2));
  process.exit(success ? 0 : 1);
}

main();
