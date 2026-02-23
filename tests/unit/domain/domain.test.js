'use strict';

// Tests for the Domain layer

const root = require('path').resolve(__dirname, '../../../');
const GitHubEvent  = require(root + '/src/domain/entities/GitHubEvent');
const { EventFactory, PushEvent, WatchEvent, ForkEvent,
        IssuesEvent, CreateEvent, DeleteEvent, UnknownEvent } = require(root + '/src/domain/events/index');
const IActivityRepository = require(root + '/src/domain/ports/IActivityRepository');
const IRenderer           = require(root + '/src/domain/ports/IRenderer');

const { test, assert, assertThrows, section } = require(root + '/tests/helpers');

// ─── Minimal mock palette ─────────────────────────────────────────────
const mockPalette = { paint: (_, t) => t, bold: t => t };

const makeRaw = (type, payload = {}) => ({
  type, repo: { name: 'user/repo' },
  payload, created_at: new Date().toISOString(),
});

// ── Abstraction — GitHubEvent ─────────────────────────────────────────
section('Domain — Abstraction: GitHubEvent');

test('new GitHubEvent() throws (abstract class)', () => {
  assertThrows(() => new GitHubEvent(makeRaw('X')), 'abstract');
});

test('Subclass without format() throws when called', () => {
  class Broken extends GitHubEvent {}
  assertThrows(() => new Broken(makeRaw('X')).format(), 'must implement format()');
});

test('null rawEvent → TypeError', () => {
  assertThrows(() => new PushEvent(null, mockPalette), 'valid object');
});

test('rawEvent without repo.name → TypeError', () => {
  assertThrows(() => new PushEvent({ type: 'PushEvent', payload: {}, created_at: '' }, mockPalette), 'repo.name');
});

// ── Encapsulation — Read-only getters ─────────────────────────────────
section('Domain — Encapsulation: read-only getters');

test('repoName returns the correct value', () => {
  const e = new PushEvent(makeRaw('PushEvent', { commits: [] }), mockPalette);
  assert(e.repoName === 'user/repo', `repoName: "${e.repoName}"`);
});

test('repoName cannot be overwritten (getter without setter)', () => {
  const e = new PushEvent(makeRaw('PushEvent', { commits: [] }), mockPalette);
  assertThrows(() => { e.repoName = 'hacked'; }, '');
});

test('#rawEvent is inaccessible from outside', () => {
  const e = new PushEvent(makeRaw('PushEvent', { commits: [] }), mockPalette);
  assert(e['#rawEvent'] === undefined, '#rawEvent must be private');
});

// ── Polymorphism — format() ───────────────────────────────────────────
section('Domain — Polymorphism: format()');

test('PushEvent 1 commit → singular word', () => {
  const e = new PushEvent(makeRaw('PushEvent', { commits: [{}] }), mockPalette);
  assert(e.format().includes('1') && e.format().includes('commit') && !e.format().includes('commits'));
});

test('PushEvent 3 commits → plural word', () => {
  const e = new PushEvent(makeRaw('PushEvent', { commits: [{},{},{}] }), mockPalette);
  assert(e.format().includes('commits'));
});

test('WatchEvent → contains "Starred"', () => {
  assert(new WatchEvent(makeRaw('WatchEvent'), mockPalette).format().includes('Starred'));
});

test('ForkEvent → contains "Forked"', () => {
  const e = new ForkEvent(makeRaw('ForkEvent', { forkee: { full_name: 'u/r' } }), mockPalette);
  assert(e.format().includes('Forked'));
});

test('IssuesEvent → contains action and title', () => {
  const e = new IssuesEvent(makeRaw('IssuesEvent', { action: 'opened', issue: { title: 'Bug' } }), mockPalette);
  assert(e.format().includes('Opened') && e.format().includes('Bug'));
});

test('UnknownEvent → displays cleaned event type', () => {
  const e = new UnknownEvent(makeRaw('WeirdEvent'), mockPalette);
  assert(e.format().includes('Weird'));
});

test('Same format() call → different output per class (polymorphism)', () => {
  const raw   = makeRaw('PushEvent', { commits: [{}] });
  const push  = new PushEvent(raw, mockPalette);
  const watch = new WatchEvent({ ...raw, type: 'WatchEvent' }, mockPalette);
  assert(push.format() !== watch.format());
});

// ── EventFactory ──────────────────────────────────────────────────────
section('Domain — EventFactory');

test('create(PushEvent) → PushEvent instance', () => {
  assert(EventFactory.create(makeRaw('PushEvent', { commits: [] }), mockPalette) instanceof PushEvent);
});

test('create(WatchEvent) → WatchEvent instance', () => {
  assert(EventFactory.create(makeRaw('WatchEvent'), mockPalette) instanceof WatchEvent);
});

test('create(unknown type) → UnknownEvent instance', () => {
  assert(EventFactory.create(makeRaw('AlienEvent'), mockPalette) instanceof UnknownEvent);
});

test('new EventFactory() throws (utility class)', () => {
  assertThrows(() => new EventFactory(), 'cannot be instantiated');
});

// ── Ports (interfaces) ────────────────────────────────────────────────
section('Domain — Ports (interfaces)');

test('new IActivityRepository() throws (interface)', () => {
  assertThrows(() => new IActivityRepository(), 'interface');
});

test('new IRenderer() throws (interface)', () => {
  assertThrows(() => new IRenderer(), 'interface');
});

test('IActivityRepository subclass without implementation throws on call', async () => {
  class FakeRepo extends IActivityRepository {}
  try {
    await new FakeRepo().getRecentActivity('user');
    throw new Error('__NO_ERROR__');
  } catch(err) {
    assert(err.message !== '__NO_ERROR__' && err.message.includes('must implement'));
  }
});
