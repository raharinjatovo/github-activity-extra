'use strict';

// ══════════════════════════════════════════════════════════════════════
// PRESENTATION — ColorPalette
//
// Presentation-layer utility only.
// The domain does NOT know this class directly —
// it receives a palette via dependency injection.
// ══════════════════════════════════════════════════════════════════════

class ColorPalette {
  // Private field — ANSI color codes, frozen and inaccessible from outside
  #codes = Object.freeze({
    reset:  '\x1b[0m',
    bold:   '\x1b[1m',
    green:  '\x1b[32m',
    yellow: '\x1b[33m',
    blue:   '\x1b[34m',
    cyan:   '\x1b[36m',
    red:    '\x1b[31m',
    gray:   '\x1b[90m',
  });

  // Public interface — only way to access the private color codes
  paint(colorName, text) {
    const code = this.#codes[colorName] ?? this.#codes.reset; // safe fallback
    return `${code}${String(text)}${this.#codes.reset}`;
  }

  bold(text) {
    return `${this.#codes.bold}${String(text)}${this.#codes.reset}`;
  }
}

module.exports = ColorPalette;
