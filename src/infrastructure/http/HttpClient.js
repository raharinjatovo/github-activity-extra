'use strict';

// ══════════════════════════════════════════════════════════════════════
// INFRASTRUCTURE — HTTP layer
//
// This layer handles the technical details of network communication.
// It is completely isolated from the domain and application layers.
// ══════════════════════════════════════════════════════════════════════

const https = require('https');

// ─── Abstract base class ─────────────────────────────────────────────
class HttpClient {
  #timeoutMs;

  constructor(timeoutMs = 8000) {
    if (new.target === HttpClient) {
      throw new Error('[Infrastructure] HttpClient is abstract.');
    }
    if (typeof timeoutMs !== 'number' || timeoutMs <= 0) {
      throw new TypeError('[Infrastructure] timeoutMs must be a positive number.');
    }
    this.#timeoutMs = timeoutMs;
  }

  // Read-only getter — subclasses can read but never overwrite the timeout
  get timeout() { return this.#timeoutMs; }

  /** @returns {Promise<{statusCode: number, body: string}>} */
  async get(_url) {
    throw new Error(`[Infrastructure] "${this.constructor.name}" must implement get(url).`);
  }
}

// ─── Concrete implementation using Node.js native https module ────────
class NativeHttpsClient extends HttpClient {
  #defaultHeaders;

  constructor(timeoutMs = 8000) {
    super(timeoutMs);
    // Freeze the headers so they can never be mutated after construction
    this.#defaultHeaders = Object.freeze({
      'User-Agent': 'github-activity-cli',
      'Accept':     'application/vnd.github+json',
    });
  }

  async get(url) {
    const parsed  = new URL(url);
    const options = {
      hostname: parsed.hostname,
      path:     parsed.pathname + parsed.search,
      method:   'GET',
      headers:  this.#defaultHeaders,
    };
    return this.#sendRequest(options);
  }

  // Private method — low-level implementation detail hidden from outside
  #sendRequest(options) {
    return new Promise((resolve, reject) => {
      const req = https.request(options, (res) => {
        let raw = '';
        res.on('data', chunk => raw += chunk);
        res.on('end', () => resolve({ statusCode: res.statusCode, body: raw }));
      });
      req.on('error', err => reject(new Error(`Network error: ${err.message}`)));
      req.setTimeout(this.timeout, () => {
        req.destroy();
        reject(new Error(`Request timed out after ${this.timeout}ms. Check your connection.`));
      });
      req.end();
    });
  }
}

module.exports = { HttpClient, NativeHttpsClient };
