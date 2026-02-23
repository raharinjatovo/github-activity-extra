'use strict';

// ══════════════════════════════════════════════════════════════════════
// TEST RUNNER — Runs all test files layer by layer
// ══════════════════════════════════════════════════════════════════════

const path = require('path');

const testFiles = [
  path.resolve(__dirname, 'unit/domain/domain.test.js'),
  path.resolve(__dirname, 'unit/application/application.test.js'),
  path.resolve(__dirname, 'unit/infrastructure/infrastructure.test.js'),
  path.resolve(__dirname, 'unit/presentation/presentation.test.js'),
];

const layers = ['🔵 Domain', '🟢 Application', '🟠 Infrastructure', '🟣 Presentation'];

async function runAll() {
  console.log('\n╔══════════════════════════════════════════════╗');
  console.log('║      GITHUB ACTIVITY CLI — TEST SUITE       ║');
  console.log('║      Clean Architecture — 4 layers          ║');
  console.log('╚══════════════════════════════════════════════╝');

  let totalPassed = 0;
  let totalFailed = 0;

  for (let i = 0; i < testFiles.length; i++) {
    const file = testFiles[i];
    console.log(`\n${'═'.repeat(50)}`);
    console.log(`  ${layers[i]}`);
    console.log(`${'═'.repeat(50)}`);

    const { resetCounters, getSummary } = require('./helpers');
    resetCounters();

    try {
      // Clear require cache so counters reset between layers
      const fullPath = path.resolve(__dirname, file);
      delete require.cache[fullPath];
      require(fullPath);
    } catch (err) {
      console.error(`\n  💥 Error loading ${file}: ${err.message}`);
    }

    const { passed, failed } = getSummary();
    totalPassed += passed;
    totalFailed += failed;

    console.log(`\n  → ${passed} passed, ${failed} failed`);
  }

  console.log(`\n${'═'.repeat(50)}`);
  console.log(`  TOTAL: ✅ ${totalPassed} passed  ${totalFailed > 0 ? `❌ ${totalFailed} failed` : ''}`);
  console.log(`${'═'.repeat(50)}\n`);

  process.exit(totalFailed > 0 ? 1 : 0);
}

runAll();
