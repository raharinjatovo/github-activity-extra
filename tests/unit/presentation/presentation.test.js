'use strict';

// Tests for the Presentation layer

const root = require('path').resolve(__dirname, '../../../');
const ColorPalette           = require(root + '/src/presentation/renderer/ColorPalette');
const TerminalRenderer       = require(root + '/src/presentation/renderer/TerminalRenderer');
const CliController          = require(root + '/src/presentation/cli/CliController');
const GetUserActivityUseCase = require(root + '/src/application/usecases/GetUserActivityUseCase');
const IActivityRepository    = require(root + '/src/domain/ports/IActivityRepository');

const { test, assert, assertThrows, section } = require(root + '/tests/helpers');

// ─── Mocks ───────────────────────────────────────────────────────────
const makeRaw = () => ({
  type: 'PushEvent', repo: { name: 'user/repo' },
  payload: { commits: [{}] }, created_at: new Date().toISOString(),
});

class MockRepo extends IActivityRepository {
  async getRecentActivity() { return [makeRaw()]; }
}

// Tracks which renderer methods were called
class MockRenderer {
  constructor() { this.calls = []; }
  render(u, e)   { this.calls.push({ method: 'render', u, e }); }
  renderError(m) { this.calls.push({ method: 'renderError', m }); }
  renderUsage()  { this.calls.push({ method: 'renderUsage' }); }
}

// ── ColorPalette ──────────────────────────────────────────────────────
section('Presentation — ColorPalette');

test('paint() returns text wrapped in ANSI codes', () => {
  const p = new ColorPalette();
  const r = p.paint('green', 'test');
  assert(r.includes('test') && r.includes('\x1b['), 'Must contain text and an ANSI code');
});

test('paint() with unknown color → fallback without crash', () => {
  const p = new ColorPalette();
  const r = p.paint('unknownColor', 'text');
  assert(r.includes('text'), 'Must still contain the text');
});

test('bold() returns the text in bold', () => {
  const p = new ColorPalette();
  assert(p.bold('hello').includes('hello'));
});

test('#codes is inaccessible from outside', () => {
  const p = new ColorPalette();
  assert(p['#codes'] === undefined, '#codes must be private');
});

// ── TerminalRenderer ──────────────────────────────────────────────────
section('Presentation — TerminalRenderer');

test('invalid palette → TypeError', () => {
  assertThrows(() => new TerminalRenderer({}), 'ColorPalette');
});

test('render() does not throw with 0 events', () => {
  const r = new TerminalRenderer(new ColorPalette());
  r.render('user', []); // must not throw
  assert(true);
});

test('render() does not throw with events', () => {
  const r = new TerminalRenderer(new ColorPalette());
  r.render('user', [makeRaw()]);
  assert(true);
});

// ── CliController ─────────────────────────────────────────────────────
section('Presentation — CliController');

test('invalid useCase → TypeError', () => {
  assertThrows(() => new CliController({}, new MockRenderer()), 'GetUserActivityUseCase');
});

test('invalid renderer → TypeError', () => {
  const uc = new GetUserActivityUseCase(new MockRepo());
  assertThrows(() => new CliController(uc, {}), 'IRenderer');
});

test('handle([]) → calls renderUsage, returns false', async () => {
  const uc       = new GetUserActivityUseCase(new MockRepo());
  const renderer = new MockRenderer();
  const ctrl     = new CliController(uc, renderer);
  const result   = await ctrl.handle([]);
  assert(!result, 'Must return false');
  assert(renderer.calls.some(c => c.method === 'renderUsage'), 'Must call renderUsage');
});

test("handle(['']) → calls renderUsage (empty username)", async () => {
  const uc       = new GetUserActivityUseCase(new MockRepo());
  const renderer = new MockRenderer();
  const ctrl     = new CliController(uc, renderer);
  const result   = await ctrl.handle(['']);
  assert(!result, 'Must return false');
  assert(renderer.calls.some(c => c.method === 'renderUsage'));
});

test("handle(['torvalds']) → calls render, returns true", async () => {
  const uc       = new GetUserActivityUseCase(new MockRepo());
  const renderer = new MockRenderer();
  const ctrl     = new CliController(uc, renderer);
  const result   = await ctrl.handle(['torvalds']);
  assert(result, 'Must return true');
  assert(renderer.calls.some(c => c.method === 'render'), 'Must call render');
});

test('use case failure → calls renderError, returns false', async () => {
  class FailRepo extends IActivityRepository {
    async getRecentActivity() { throw new Error('API down'); }
  }
  const uc       = new GetUserActivityUseCase(new FailRepo());
  const renderer = new MockRenderer();
  const ctrl     = new CliController(uc, renderer);
  const result   = await ctrl.handle(['torvalds']);
  assert(!result, 'Must return false');
  assert(renderer.calls.some(c => c.method === 'renderError'), 'Must call renderError');
});
