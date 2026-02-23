'use strict';

// Tests for the Application layer

const root = require('path').resolve(__dirname, '../../../');
const GetUserActivityUseCase = require(root + '/src/application/usecases/GetUserActivityUseCase');
const ActivityResultDto      = require(root + '/src/application/dto/ActivityResultDto');
const IActivityRepository    = require(root + '/src/domain/ports/IActivityRepository');

const { test, assert, assertThrows, assertAsync, section } = require(root + '/tests/helpers');

// ─── Mock repository ─────────────────────────────────────────────────
const makeRaw = (type = 'PushEvent') => ({
  type, repo: { name: 'user/repo' },
  payload: { commits: [{}] },
  created_at: new Date().toISOString(),
});

class MockRepository extends IActivityRepository {
  #events;
  #shouldFail;
  constructor(events = [makeRaw()], shouldFail = false) {
    super();
    this.#events     = events;
    this.#shouldFail = shouldFail;
  }
  async getRecentActivity() {
    if (this.#shouldFail) throw new Error('Simulated repository error');
    return this.#events;
  }
}

// ── GetUserActivityUseCase ────────────────────────────────────────────
section('Application — GetUserActivityUseCase');

test('invalid repository → TypeError', () => {
  assertThrows(() => new GetUserActivityUseCase({}), 'IActivityRepository');
});

test('negative defaultLimit → TypeError', () => {
  assertThrows(() => new GetUserActivityUseCase(new MockRepository(), -1), 'positive integer');
});

test('empty username → TypeError', async () => {
  const uc = new GetUserActivityUseCase(new MockRepository());
  await assertAsync(() => uc.execute(''), 'non-empty string');
});

test('username with invalid characters → Error', async () => {
  const uc = new GetUserActivityUseCase(new MockRepository());
  await assertAsync(() => uc.execute('invalid username!'), 'Invalid');
});

test('valid execute() → returns ActivityResultDto', async () => {
  const repo   = new MockRepository([makeRaw(), makeRaw('WatchEvent')]);
  const uc     = new GetUserActivityUseCase(repo);
  const result = await uc.execute('torvalds');
  assert(result instanceof ActivityResultDto, 'Must return an ActivityResultDto');
  assert(result.username === 'torvalds', `username: "${result.username}"`);
  assert(result.count === 2, `count: ${result.count}`);
});

test('repository failure → error propagates up', async () => {
  const repo = new MockRepository([], true);
  const uc   = new GetUserActivityUseCase(repo);
  await assertAsync(() => uc.execute('torvalds'), 'Simulated repository error');
});

// ── ActivityResultDto ─────────────────────────────────────────────────
section('Application — ActivityResultDto');

test('empty username → TypeError', () => {
  assertThrows(() => new ActivityResultDto('', []), 'non-empty string');
});

test('non-array events → TypeError', () => {
  assertThrows(() => new ActivityResultDto('user', null), 'array');
});

test('events array is immutable (Object.freeze)', () => {
  const dto = new ActivityResultDto('user', [makeRaw()]);
  assert(Object.isFrozen(dto.events), 'events must be frozen');
});

test('fetchedAt is a Date instance', () => {
  const dto = new ActivityResultDto('user', []);
  assert(dto.fetchedAt instanceof Date, 'fetchedAt must be a Date');
});

test('count reflects the number of events', () => {
  const dto = new ActivityResultDto('user', [makeRaw(), makeRaw()]);
  assert(dto.count === 2, `count: ${dto.count}`);
});
