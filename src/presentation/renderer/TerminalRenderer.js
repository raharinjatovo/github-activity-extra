'use strict';

// ══════════════════════════════════════════════════════════════════════
// PRESENTATION — TerminalRenderer
//
// Implements the IRenderer port from the domain.
// Single responsibility: display data in the terminal.
// It knows nothing about use cases, repositories, or HTTP.
// ══════════════════════════════════════════════════════════════════════

const IRenderer        = require('../../domain/ports/IRenderer');
const { EventFactory } = require('../../domain/events/index');
const ColorPalette     = require('./ColorPalette');

class TerminalRenderer extends IRenderer {
  #palette;
  #separatorLength;

  constructor(palette, separatorLength = 60) {
    super();
    if (!(palette instanceof ColorPalette)) {
      throw new TypeError('[Renderer] palette must be an instance of ColorPalette.');
    }
    this.#palette         = palette;
    this.#separatorLength = separatorLength;
  }

  render(username, events) {
    this.#printHeader(username);

    if (events.length === 0) {
      console.log(this.#palette.paint('gray', '  No recent public activity found.'));
    } else {
      events.forEach(rawEvent => this.#printEvent(rawEvent));
    }

    this.#printFooter(events.length);
  }

  renderError(message) {
    console.error(this.#palette.paint('red', `\n  ✗ ${message}\n`));
  }

  renderUsage() {
    console.error(this.#palette.paint('red',    '\n  ✗ Error: missing username.'));
    console.log(this.#palette.paint('yellow', '  Usage  : node src/main.js <username>'));
    console.log(this.#palette.paint('gray',   '  Example: node src/main.js torvalds\n'));
  }

  // ── Private methods ───────────────────────────────────────────────────
  #printHeader(username) {
    console.log('');
    console.log(this.#palette.bold(`📋 Recent activity for ${this.#palette.paint('cyan', username)}:`));
    console.log(this.#palette.paint('gray', '─'.repeat(this.#separatorLength)));
  }

  #printEvent(rawEvent) {
    // Polymorphism in action: EventFactory picks the right subclass,
    // then format() calls the correct implementation automatically.
    const event = EventFactory.create(rawEvent, this.#palette);
    console.log(`  ${event.format()}  ${this.#palette.paint('gray', event.getFormattedDate())}`);
  }

  #printFooter(count) {
    console.log(this.#palette.paint('gray', '─'.repeat(this.#separatorLength)));
    console.log(this.#palette.paint('gray', `  ${count} event(s) displayed\n`));
  }
}

module.exports = TerminalRenderer;
