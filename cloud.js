'use strict';
const BASE = 'https://home-api.smartdevice.liebherr.com/v1/';

class Cloud {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.denied = 0;
  }

  async api(path, body) {
    if (this.denied >= 3) throw Object.assign(new Error('API key rejected / API-Schlüssel abgelehnt'), { fatal: true });
    const res = await fetch(BASE + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'api-key': this.apiKey, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 401 || res.status === 403) this.denied++;
    else this.denied = 0;
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} (${path})`), { status: res.status, fatal: this.denied >= 3 });
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
}

module.exports = { Cloud };
