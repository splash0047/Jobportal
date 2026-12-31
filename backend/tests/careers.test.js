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
  await assert.rejects(
    loadBoard(lever, { request: async () => new Response('<html>') }),
    /Invalid/,
  );
});
test('read-only preview rejects writes and reports failure without fallback data', async (t) => {
  const { default: handler } =
    await import('../../frontend/job-portal/netlify/functions/careers.mjs');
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
    const credentials = {
      email: 'candidate@example.org',
      password: randomUUID(),
      name: 'Candidate',
    };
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
    const found = await request(
      '/jobs?limit=1&source=Greenhouse&q=NICE&location=Pune&skill=SQL',
      200,
    );
    assert.equal(found.total, 1);
    assert.equal(found.items[0]._id, job.id);
    assert.equal((await request('/jobs?source=WorkFlow', 200)).length, 0);
    await request('/jobs?source=unknown', 400);
    await request('/jobs/' + job.id + '/save', 200, 'PUT', token);
    await request('/applications', 409, 'POST', token, { jobId: job.id });
    assert.equal(await Application.countDocuments(), 0);
    const other = await request('/auth/register', 201, 'POST', '', {
      ...credentials,
      email: 'another@example.org',
    });
    const recruiter = await request('/auth/register', 201, 'POST', '', {
      ...credentials,
      email: 'recruiter@example.org',
      role: 'recruiter',
    });
    await request('/career/alerts', 401);
    await request('/career/tracker', 403, 'GET', recruiter.token);
    await request('/career/alerts?level=bad', 400, 'POST', token);
    await request('/jobs?level=unknown', 400);
    const follow = '/career/alerts?q=NICE&level=fresher&location=Pune';
    await request(follow, 201, 'POST', token);
    await request(follow, 409, 'POST', token);
    const alerts = () => request('/career/alerts', 200, 'GET', token);
    assert.equal((await alerts())[0].count, 0);
    const newRow = {
      ...row,
      id: 887,
      absolute_url: 'https://job-boards.eu.greenhouse.io/nice/jobs/887',
      first_published: '2024-01-01',
      content: 'Freshers can apply.',
    };
    const snapshot = parseFeed(nice, { jobs: [row, newRow] });
    await saveSnapshot(nice, snapshot);
    const [alert] = await alerts();
    assert.equal(alert.count, 1);
    const fresh = await request('/jobs?level=fresher&limit=12', 200);
    assert.equal(fresh.total, 1);
    assert.equal(fresh.companies, 1);
    assert.equal(fresh.items[0]._id, alert.matches[0]._id);
    assert.deepEqual(await request('/career/alerts', 200, 'GET', other.token), []);
    await request('/career/alerts/' + alert._id, 404, 'PATCH', other.token, {
      through: alert.through,
    });
    await request('/career/alerts/' + alert._id, 200, 'PATCH', token, { through: alert.through });
    await saveSnapshot(nice, snapshot);
    assert.equal((await alerts())[0].count, 0);
    await request('/career/alerts/' + alert._id, 204, 'DELETE', token);
    assert.deepEqual(await alerts(), []);
    // The listing predates the follow. Only its reopening should be unread.
    await request('/career/alerts?time=reopened', 201, 'POST', token);
    const [before] = await alerts();
    assert.equal(before.count, 0);
    const reopen = new Date();
    await Job.updateOne({ _id: job._id }, { $set: { reopenedAt: reopen } });
    const mark = (through, status = 200) =>
      request('/career/alerts/' + before._id, status, 'PATCH', token, { through });
    await mark('invalid', 400);
    await mark(before.through);
    const [after] = await alerts();
    assert.equal(after.count, 1);
    assert.equal(after.matches[0]._id, job.id);
    const { matches } = require('../mail/digest');
    const since = new Date(Date.now() - 86400000);
    const user = {
      alerts: [{ search: 'time=reopened', followedAt: new Date(before.through) }],
      digest: { since },
    };
    assert.equal((await matches(user, new Date()))[0]._id.toString(), job.id);
    await mark(after.through);
    await mark(before.through);
    assert.equal((await alerts())[0].count, 0);
    await request('/career/alerts/' + before._id, 204, 'DELETE', token);
    const path = '/career/tracker/' + job.id;
    const tracked = () => request('/career/tracker', 200, 'GET', token);
    assert.deepEqual(await tracked(), []);
    await request(path, 200, 'PUT', token);
    await request(path, 400, 'PATCH', token, { status: 'arbitrary' });
    await request(path, 200, 'PATCH', token, { status: 'Interview' });
    await request(path, 200, 'PUT', token);
    await request(path, 404, 'PATCH', other.token, { status: 'Offer' });
    await request(path, 204, 'DELETE', other.token);
    const records = await tracked();
    assert.equal(records.length, 1);
    assert.equal(records[0].status, 'Interview');
    assert.equal(await Application.countDocuments(), 0);
    await Job.deleteOne({ _id: fresh.items[0]._id });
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
    await request(path, 409, 'PUT', token);
    assert.equal((await tracked()).length, 1);
    await request(path, 204, 'DELETE', token);
    assert.deepEqual(await tracked(), []);
    await request('/auth/logout', 204, 'POST', token);
    await request('/auth/me', 401, 'GET', token);
    const login = await request('/auth/login', 200, 'POST', '', credentials);
    await request('/auth/me', 200, 'GET', login.token);
  },
);

test('employer registry is unique and restricted to supported boards', () => {
  const boards = sources({});
  assert(boards.length >= 50 && boards.length <= 100);
  assert.equal(new Set(boards.map((b) => b.slug)).size, boards.length);
  assert.equal(new Set(boards.map((b) => b.company)).size, boards.length);
  for (const b of boards) assert.match(b.slug, /^[a-z0-9-]+$/i);
});

test('eligibility requires explicit evidence and respects minimum experience', () => {
  const classify = require('../careers/eligibility');
  const role = (description) => classify('Engineer', 'Full-time', description)?.level;
  assert.equal(role('No prior experience required.'), 'fresher');
  assert.equal(role('0–2 years of experience'), 'fresher');
  assert.equal(role('1+ years of experience'), 'one');
  for (const bound of ['Up to', 'Maximum', 'At most', 'Less than', 'Under', 'No more than'])
    assert.equal(role(bound + ' 1 year of experience'), undefined, bound);
  assert.equal(role('Freshers can apply. Up to 1 year of experience.'), 'fresher');
  assert.equal(role('Freshers not eligible'), undefined);
  assert.equal(role('1.5 years of experience'), undefined);
  assert.equal(role('Mentor new graduates in our team.'), undefined);
  assert.equal(role('Freshers can apply. Minimum 3 years of experience.'), undefined);
  assert.equal(role('Manage new graduate hires. 4 years of work experience'), undefined);
  assert.equal(role('We were founded 1 year ago.'), undefined);
  assert.equal(role('Work as part of a team.'), undefined);
  assert.equal(classify('Research Intern', 'Internship', '').level, 'intern');
  assert.equal(classify('Senior Engineer', 'Full-time', 'Fresh graduates'), undefined);
  const job = parseFeed(lever, [
    {
      id: 'abc',
      text: 'Engineer',
      categories: { location: 'Pune' },
      applyUrl: 'https://jobs.lever.co/zeta/abc/apply',
      lists: [{ content: '<li>1-2 years of experience</li>' }],
    },
  ]).jobs[0];
  assert.equal(job.eligibility.level, 'one');
});

test('preview cache only reuses recent openings on failure and respects successful removals', async (t) => {
  const { default: handler } =
    await import('../../frontend/job-portal/netlify/functions/careers.mjs?cache-test');
  const start = Date.now();
  let now = start,
    response = 'ready';
  t.mock.method(Date, 'now', () => now);
  t.mock.method(global, 'fetch', async (url) => {
    if (response === 'offline' || !url.includes('/boards/nice/'))
      return new Response('', { status: 503 });
    return Response.json({ jobs: response === 'ready' ? [row] : [] });
  });
  const read = () => handler({ method: 'GET' });
  assert.equal((await (await read()).json()).jobs.length, 1);
  now += 360000;
  response = 'offline';
  const delayed = await (await read()).json();
  assert.equal(delayed.jobs.length, 1);
  assert.deepEqual(delayed.delayed, ['NICE']);
  now += 360000;
  response = 'empty';
  assert.equal((await (await read()).json()).jobs.length, 0);
  now += 360000;
  response = 'ready';
  assert.equal((await (await read()).json()).jobs.length, 1);
  now += 3600000;
  response = 'offline';
  assert.equal((await read()).status, 503);
});

test('hourly alerts intersect saved search time with the unread interval', async () => {
  const until = new Date('2027-01-02T12:00:00Z');
  const window = require('../careers/alertWindow');
  for (const age of [120, 15]) {
    const since = new Date(+until - age * 60000);
    const { filter } = await window('time=hour', since, until);
    assert.equal(+filter.firstSeenAt.$gt, +until - Math.min(age, 60) * 60000);
    assert.equal(+filter.firstSeenAt.$lte, +until);
  }
});
