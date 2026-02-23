'use strict';

// ══════════════════════════════════════════════════════════════════════
// DOMAIN — GitHub Event subclasses (concrete implementations)
//
// Each GitHub event type is a domain entity.
// They all extend GitHubEvent and implement format().
// ColorPalette is injected to keep the domain decoupled
// from any specific color rendering system.
// ══════════════════════════════════════════════════════════════════════

const GitHubEvent = require('../entities/GitHubEvent');

// ─── Concrete subclasses ─────────────────────────────────────────────

class PushEvent extends GitHubEvent {
  #commitCount;
  constructor(rawEvent, palette) {
    super(rawEvent);
    this.#commitCount = rawEvent.payload?.commits?.length ?? 0;
    this._palette = palette;
  }
  format() {
    const word = this.#commitCount > 1 ? 'commits' : 'commit';
    return `${this._palette.paint('green', '⬆')}  Pushed ${this._palette.bold(this.#commitCount)} ${word} to ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class IssuesEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    const action = GitHubEvent.capitalize(this.payload.action);
    const title  = this.payload.issue?.title ?? '—';
    return `${this._palette.paint('yellow', '!')}  ${action} an issue in ${this._palette.paint('cyan', this.repoName)} — "${title}"`;
  }
}

class IssueCommentEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('yellow', '💬')} Commented on an issue in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class PullRequestEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    const action = GitHubEvent.capitalize(this.payload.action);
    const title  = this.payload.pull_request?.title ?? '—';
    return `${this._palette.paint('blue', '⎇')}  ${action} a pull request in ${this._palette.paint('cyan', this.repoName)} — "${title}"`;
  }
}

class PullRequestReviewEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('blue', '✔')}  Reviewed a pull request in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class WatchEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('yellow', '★')}  Starred ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class ForkEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    const fork = this._palette.paint('cyan', this.payload.forkee?.full_name ?? '');
    return `${this._palette.paint('cyan', '⑂')}  Forked ${this._palette.paint('cyan', this.repoName)} → ${fork}`;
  }
}

class CreateEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    const ref = this.payload.ref ? this._palette.bold(this.payload.ref) + ' in ' : '';
    return `${this._palette.paint('green', '+')}  Created ${this.payload.ref_type} ${ref}${this._palette.paint('cyan', this.repoName)}`;
  }
}

class DeleteEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('red', '-')}  Deleted ${this.payload.ref_type} ${this._palette.bold(this.payload.ref)} in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class ReleaseEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    const tag = this._palette.bold(this.payload.release?.tag_name ?? '');
    return `${this._palette.paint('green', '🚀')} Released ${tag} in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class PublicEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('green', '🌍')} Made ${this._palette.paint('cyan', this.repoName)} public`;
  }
}

class MemberEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    const action = GitHubEvent.capitalize(this.payload.action);
    const member = this._palette.bold(this.payload.member?.login ?? '');
    return `${this._palette.paint('blue', '👤')} ${action} ${member} as collaborator in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class CommitCommentEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('yellow', '💬')} Commented on a commit in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class GollumEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('gray', '📖')} Updated wiki in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

class UnknownEvent extends GitHubEvent {
  constructor(rawEvent, palette) { super(rawEvent); this._palette = palette; }
  format() {
    return `${this._palette.paint('gray', '•')}  ${this.eventType.replace('Event', '')} in ${this._palette.paint('cyan', this.repoName)}`;
  }
}

// ─── EventFactory ────────────────────────────────────────────────────

class EventFactory {
  // Private registry — maps event type strings to their classes
  static #registry = new Map([
    ['PushEvent',              PushEvent],
    ['IssuesEvent',            IssuesEvent],
    ['IssueCommentEvent',      IssueCommentEvent],
    ['PullRequestEvent',       PullRequestEvent],
    ['PullRequestReviewEvent', PullRequestReviewEvent],
    ['WatchEvent',             WatchEvent],
    ['ForkEvent',              ForkEvent],
    ['CreateEvent',            CreateEvent],
    ['DeleteEvent',            DeleteEvent],
    ['ReleaseEvent',           ReleaseEvent],
    ['PublicEvent',            PublicEvent],
    ['MemberEvent',            MemberEvent],
    ['CommitCommentEvent',     CommitCommentEvent],
    ['GollumEvent',            GollumEvent],
  ]);

  // Only public entry point — hides which class gets instantiated
  static create(rawEvent, palette) {
    const EventClass = EventFactory.#registry.get(rawEvent?.type) ?? UnknownEvent;
    return new EventClass(rawEvent, palette);
  }

  constructor() {
    throw new Error('[Domain] EventFactory cannot be instantiated.');
  }
}

module.exports = {
  EventFactory,
  PushEvent, IssuesEvent, IssueCommentEvent,
  PullRequestEvent, PullRequestReviewEvent,
  WatchEvent, ForkEvent, CreateEvent, DeleteEvent,
  ReleaseEvent, PublicEvent, MemberEvent,
  CommitCommentEvent, GollumEvent, UnknownEvent,
};
