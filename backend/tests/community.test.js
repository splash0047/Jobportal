const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summary } = require('../routes/community');
const { inspect, feeWarning, fingerprint } = require('../careers/quality');
test('aggregates require five reports per metric and suppress small categories', () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({
    days: i + 1,
    format: 'HR',
    lpa: i === 0 ? 10 : null,
    outcome: i === 0 ? 'Offer' : 'Interview',
    owner: 'private',
  }));
  assert.equal(summary(rows.slice(1)).available, false);
  const result = summary(rows);
  assert.equal(result.days, 3);
  assert.equal(result.lpa, null);
  assert.deepEqual(result.outcome, []);
  assert.deepEqual(result.format, [['HR', 5]]);
  assert(!JSON.stringify(result).includes('private'));
});
test('link checks use approved provider paths and never follow redirects', async () => {
  const e = {
    provider: 'Greenhouse',
    board: 'nice',
    postingId: '23',
    applyUrl: 'https://job-boards.eu.greenhouse.io/nice/jobs/23',
  };
  let calls = 0;
  const request = async (url, options) => {
    calls++;
    assert.equal(options.redirect, 'manual');
    return { status: 410 };
  };
  assert.equal(
    await inspect({ ...e, applyUrl: 'https://unknown.example/jobs/23' }, request),
    'unknown',
  );
  assert.equal(await inspect(e, request), 'missing');
  assert.equal(calls, 1);
  assert.equal(await inspect(e, async () => ({ status: 429 })), 'unknown');
  assert(feeWarning('Pay a registration fee first.'));
  assert.equal(fingerprint({ external: e, description: 'short' }), undefined);
});
