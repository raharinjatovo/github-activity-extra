'use strict';

// ══════════════════════════════════════════════════════════════════════
// TEST HELPERS — Minimal test framework with no external dependencies
// ══════════════════════════════════════════════════════════════════════

let passed = 0;
let failed = 0;

function section(name) {
  console.log(`\n${name}`);
}

function test(name, fn) {
  try {
    const result = fn();
    // Detect async test called synchronously — warn the developer
    if (result && typeof result.then === 'function') {
      console.warn(`  ⚠️  "${name}" is async — use assertAsync() instead`);
    }
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}`);
    console.error(`     → ${err.message}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message || 'Assertion failed');
}

function assertThrows(fn, expectedMessage) {
  try {
    fn();
    throw new Error('__NO_ERROR__');
  } catch (err) {
    if (err.message === '__NO_ERROR__') {
      throw new Error('No error was thrown — an error was expected');
    }
    if (expectedMessage && !err.message.includes(expectedMessage)) {
      throw new Error(`Expected message: "${expectedMessage}" — received: "${err.message}"`);
    }
  }
}

async function assertAsync(asyncFn, expectedMessage) {
  try {
    await asyncFn();
    throw new Error('__NO_ERROR__');
  } catch (err) {
    if (err.message === '__NO_ERROR__') {
      throw new Error('No error was thrown — an error was expected');
    }
    if (expectedMessage && !err.message.includes(expectedMessage)) {
      throw new Error(`Expected message: "${expectedMessage}" — received: "${err.message}"`);
    }
  }
}

function getSummary() {
  return { passed, failed };
}

function resetCounters() {
  passed = 0;
  failed = 0;
}

module.exports = { test, assert, assertThrows, assertAsync, section, getSummary, resetCounters };
