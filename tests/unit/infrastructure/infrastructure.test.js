'use strict';

// Tests for the Infrastructure layer

const root = require('path').resolve(__dirname, '../../../');
const { HttpClient, NativeHttpsClient } = require(root + '/src/infrastructure/http/HttpClient');
const GitHubActivityRepository         = require(root + '/src/infrastructure/github/GitHubActivityRepository');

const { test, assert, assertThrows, assertAsync, section } = require(root + '/tests/helpers');

// ── HttpClient (abstract) ─────────────────────────────────────────────
section('Infrastructure — HttpClient (abstract)');

test('new HttpClient() throws (abstract class)', () => {
  assertThrows(() => new HttpClient(), 'abstract');
});

test('NativeHttpsClient with negative timeout → TypeError', () => {
  assertThrows(() => new NativeHttpsClient(-1), 'positive number');
});

test('NativeHttpsClient with timeout = 0 → TypeError', () => {
  assertThrows(() => new NativeHttpsClient(0), 'positive number');
});

test('NativeHttpsClient with string timeout → TypeError', () => {
  assertThrows(() => new NativeHttpsClient('abc'), 'positive number');
});

test('NativeHttpsClient extends HttpClient', () => {
  const client = new NativeHttpsClient(5000);
  assert(client instanceof HttpClient, 'Must be instanceof HttpClient');
});

test('NativeHttpsClient.timeout returns the configured value', () => {
  const client = new NativeHttpsClient(5000);
  assert(client.timeout === 5000, `timeout: ${client.timeout}`);
});

test('#defaultHeaders is inaccessible from outside', () => {
  const client = new NativeHttpsClient();
  assert(client['#defaultHeaders'] === undefined, '#defaultHeaders must be private');
});

// ── GitHubActivityRepository ──────────────────────────────────────────
section('Infrastructure — GitHubActivityRepository');

test('invalid httpClient → TypeError', () => {
  assertThrows(() => new GitHubActivityRepository({}), 'HttpClient');
});

test('null httpClient → TypeError', () => {
  assertThrows(() => new GitHubActivityRepository(null), 'HttpClient');
});

test('HTTP 404 → clear "not found" error message', async () => {
  class FakeClient extends NativeHttpsClient {
    constructor() { super(8000); }
    async get() { return { statusCode: 404, body: '{}' }; }
  }
  const repo = new GitHubActivityRepository(new FakeClient());
  await assertAsync(() => repo.getRecentActivity('nouser', 10), 'not found');
});

test('HTTP 403 → clear "rate limit" error message', async () => {
  class FakeClient extends NativeHttpsClient {
    constructor() { super(8000); }
    async get() { return { statusCode: 403, body: '' }; }
  }
  const repo = new GitHubActivityRepository(new FakeClient());
  await assertAsync(() => repo.getRecentActivity('user', 10), 'rate limit');
});

test('invalid JSON body → parsing error', async () => {
  class FakeClient extends NativeHttpsClient {
    constructor() { super(8000); }
    async get() { return { statusCode: 200, body: 'not-json' }; }
  }
  const repo = new GitHubActivityRepository(new FakeClient());
  await assertAsync(() => repo.getRecentActivity('user', 10), 'JSON');
});

test('non-array response → error', async () => {
  class FakeClient extends NativeHttpsClient {
    constructor() { super(8000); }
    async get() { return { statusCode: 200, body: '{"not": "array"}' }; }
  }
  const repo = new GitHubActivityRepository(new FakeClient());
  await assertAsync(() => repo.getRecentActivity('user', 10), 'array');
});

test('HTTP 200 with valid array → returns the array', async () => {
  const fakeData = [{ type: 'PushEvent', repo: { name: 'u/r' }, payload: {}, created_at: '' }];
  class FakeClient extends NativeHttpsClient {
    constructor() { super(8000); }
    async get() { return { statusCode: 200, body: JSON.stringify(fakeData) }; }
  }
  const repo   = new GitHubActivityRepository(new FakeClient());
  const result = await repo.getRecentActivity('user', 10);
  assert(Array.isArray(result) && result.length === 1, 'Must return the array');
});
