const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const Job = require('../models/Job');
const User = require('../models/User');
const Application = require('../models/Application');
const { sources, parseFeed, loadBoard, applicationUrl } = require('../careers/feeds');
const { saveSnapshot, refreshBoard } = require('../careers/sync');
const [door, nice, lever, ashby] = sources({});
const [jooble] = sources({ CAREER_BOARDS: 'none', JOOBLE_IN_KEY: 'test' });
// Minimal input for testing parsers and database behavior only.
const row = {
  id: 5074035101,
  title: 'Business Applications Analyst',
  location: { name: 'Pune, India' },
  absolute_url: 'https://boards.eu.greenhouse.io/nice/jobs/5074035101?gh_jid=5074035101',
  content: '&lt;p&gt;SQL and JavaScript&lt;/p&gt;',
};
test('provider boundaries, invalid destinations, unlisted and expired roles', () => {
  const snapshot = parseFeed(nice, {
    jobs: [
      row,
      row,
      { ...row, application_deadline: '2020-01-01' },
      { ...row, id: 42, location: { name: 'Paris, France' } },
    ],
  });
  assert.equal(snapshot.jobs.length, 1);
  const j = snapshot.jobs[0];
  assert.equal(j.external.applyUrl, 'https://job-boards.eu.greenhouse.io/nice/jobs/5074035101');
  assert.deepEqual(j.external.topics, ['JavaScript', 'SQL']);
  assert.equal(j.description, 'SQL and JavaScript');
  assert.equal(j.type, 'Unspecified');
  assert.equal(applicationUrl(door, row.id, row.absolute_url), null);
  for (const raw of [
    'http://jobs.lever.co/zeta/abc/apply',
    'https://jobs.lever.co/zeta/other/apply',
    'https://jobs.lever.co.evil.invalid/zeta/abc/apply',
    'https://a@jobs.lever.co/zeta/abc/apply',
  ]) {
    assert.equal(applicationUrl(lever, 'abc', raw), null);
  }
  assert.equal(parseFeed(ashby, { jobs: [{ isListed: false }] }).jobs.length, 0);
  assert.throws(() => parseFeed(nice, { jobs: [row], meta: { total: 2 } }));
  assert.equal(parseFeed(nice, { jobs: [row, null] }).complete, false);
  assert.throws(() => parseFeed(lever, {}));
});
test('errors and Jooble credentials stay out of logs and public feeds', async () => {
  assert(!sources({}).some((b) => b.provider === 'Jooble'));
  const env = { JOOBLE_IN_KEY: randomUUID() };
  await assert.rejects(
    loadBoard(jooble, {
      env,
      request: async (url) => {
        throw Error(url);
      },
    }),
    { message: 'Feed connection failed' },
  );
  const result = await loadBoard(jooble, {
    env,
    request: async (url, options) => {
      assert(url.endsWith(env.JOOBLE_IN_KEY));
      assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error');
      assert.equal(JSON.parse(options.body).location, 'Pune');
      return Response.json({ jobs: [] });
    },
  });
  assert.equal(result.complete, false);
  await assert.rejects(
    loadBoard(lever, { request: async () => new Response('', { status: 429 }) }),
    /429/,
  );
  await assert.rejects(loadBoard(lever, { request: async () => new Response('<html>') }), /Invalid/);
});
test('read-only preview rejects writes and reports failure without fallback data', async (t) => {
  const { default: handler } = await import('../../frontend/job-portal/netlify/functions/careers.mjs');
  t.mock.method(global, 'fetch', async () => new Response('', { status: 503 }));
  assert.equal((await handler({ method: 'POST' })).status, 405);
  const failed = await handler({ method: 'GET' });
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).jobs, undefined);
});
test(
  'MongoDB import lease, search, saved jobs, retirement and session revocation',
  { skip: !process.env.TEST_MONGO_URI && 'Set TEST_MONGO_URI to a disposable local instance' },
  async (t) => {
    process.env.JWT_SECRET = randomUUID();
    process.env.SMTP_HOST = '';
    process.env.CLIENT_ORIGIN = 'http://localhost:5173';
    const { server, io } = require('../server');
    const dbName = 'career_test_' + randomUUID().replaceAll('-', '');
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
    t.after(async () => {
      await new Promise((resolve) => io.close(resolve));
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    await Promise.all([Job.init(), User.init(), Application.init()]);
    const load = async () => parseFeed(nice, { jobs: [row] });
    const runs = await Promise.all([refreshBoard(nice, { load }), refreshBoard(nice, { load })]);
    assert.deepEqual(runs.map((r) => r.status).sort(), ['ok', 'skipped']);
    const job = await Job.findOne({});
    await saveSnapshot(nice, await load());
    assert.equal(await Job.countDocuments(), 1);
    assert.equal((await Job.findOne({})).id, job.id);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const api = 'http://127.0.0.1:' + server.address().port + '/api';
    const credentials = { email: 'candidate@example.org', password: randomUUID(), name: 'Candidate' };
    async function request(path, status, method = 'GET', token = '', body) {
      const r = await fetch(api + path, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(body),
      });
      assert.equal(r.status, status, path);
      if (status !== 204) return r.json();
    }
    const { token } = await request('/auth/register', 201, 'POST', '', credentials);
    const found = await request('/jobs?limit=1&source=Greenhouse&q=NICE&location=Pune&skill=SQL', 200);
    assert.equal(found.total, 1);
    assert.equal(found.items[0]._id, job.id);
    assert.equal((await request('/jobs?source=WorkFlow', 200)).length, 0);
    await request('/jobs?source=unknown', 400);
    await request('/jobs/' + job.id + '/save', 200, 'PUT', token);
    await request('/applications', 409, 'POST', token, { jobId: job.id });
    assert.equal(await Application.countDocuments(), 0);
    const absent = { jobs: [], complete: true };
    await saveSnapshot(nice, absent);
    await saveSnapshot(nice, { ...absent, complete: false });
    const failed = await refreshBoard(nice, {
      force: true,
      load: async () => {
        throw Error();
      },
    });
    assert.equal(failed.status, 'failed');
    assert.equal((await request('/jobs', 200)).length, 1);
    await saveSnapshot(nice, absent);
    assert.equal((await request('/jobs', 200)).length, 0);
    assert((await request('/jobs/saved', 200, 'GET', token))[0].closedAt);
    await saveSnapshot(nice, await load());
    assert.equal((await request('/jobs', 200))[0]._id, job.id);
    await Job.updateOne({ _id: job.id }, { $set: { 'external.expiresAt': new Date(0) } });
    assert.equal((await request('/jobs', 200)).length, 0);
    assert((await request('/jobs/' + job.id, 200)).closedAt);
    await request('/jobs/' + job.id + '/save', 409, 'PUT', token);
    await request('/auth/logout', 204, 'POST', token);
    await request('/auth/me', 401, 'GET', token);
    const login = await request('/auth/login', 200, 'POST', '', credentials);
    await request('/auth/me', 200, 'GET', login.token);
  },
);
