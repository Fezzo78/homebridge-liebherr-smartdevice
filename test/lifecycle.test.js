'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Platform } = require('../index');

test('does not schedule another poll when an in-flight request finishes after shutdown', async () => {
  const api = new EventEmitter();
  const log = { warn() {}, error() {}, info() {}, debug() {} };
  const platform = new Platform(log, { apiKey: 'test-key' }, api);
  let finish;
  platform.cloud = { api: () => new Promise((resolve) => { finish = resolve; }) };

  const pending = platform.run();
  api.emit('shutdown');
  finish([]);
  await pending;

  assert.equal(platform.timer, undefined);
  assert.equal(platform.stopping, true);
});

test('does not start a new poll after shutdown', async () => {
  const api = new EventEmitter();
  const platform = new Platform({ warn() {}, error() {}, info() {}, debug() {} }, { apiKey: 'test-key' }, api);
  let requests = 0;
  platform.cloud = { api: async () => { requests += 1; return []; } };
  api.emit('shutdown');
  await platform.run();
  assert.equal(requests, 0);
});
