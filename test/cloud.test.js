'use strict';

const { afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { Cloud } = require('../cloud');

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

test('sends the API key and parses a successful JSON response', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      status: 200,
      text: async () => '[{"deviceId":"fridge-1"}]',
    };
  };

  const cloud = new Cloud('test-api-key');
  const result = await cloud.api('devices');

  assert.equal(request.url, 'https://home-api.smartdevice.liebherr.com/v1/devices');
  assert.equal(request.options.headers['api-key'], 'test-api-key');
  assert.deepEqual(result, [{ deviceId: 'fridge-1' }]);
});

test('sends control changes as JSON POST requests', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, text: async () => '' };
  };

  const cloud = new Cloud('test-api-key');
  const result = await cloud.api('devices/fridge-1/controls/temperature', { target: 5 });

  assert.equal(result, null);
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(request.options.body), { target: 5 });
});

test('stops after three consecutive rejected API keys', async () => {
  let requests = 0;
  global.fetch = async () => {
    requests += 1;
    return { ok: false, status: 401, text: async () => '' };
  };

  const cloud = new Cloud('rejected-key');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await assert.rejects(cloud.api('devices'), (error) => error.status === 401);
  }

  await assert.rejects(cloud.api('devices'), (error) => error.fatal === true);
  assert.equal(requests, 3);
});

test('reports rate limiting without treating it as a rejected API key', async () => {
  global.fetch = async () => ({
    ok: false,
    status: 429,
    text: async () => '',
  });

  const cloud = new Cloud('test-api-key');
  await assert.rejects(cloud.api('devices'), (error) => error.status === 429 && !error.fatal);
  assert.equal(cloud.denied, 0);
});
