const test = require('node:test');
const assert = require('node:assert/strict');

test('client resolves host-only API settings outside the frontend router', async () => {
  const { apiBase } = await import('../../frontend/job-portal/src/services/apiBase.mjs');
  assert.equal(apiBase('jobs.example.org'), 'https://jobs.example.org/api');
  assert.equal(apiBase(' https://jobs.example.org/api/ '), 'https://jobs.example.org/api');
  assert.equal(apiBase('localhost:5000'), 'http://localhost:5000/api');
  assert.equal(apiBase('/api/'), '/api');
});
