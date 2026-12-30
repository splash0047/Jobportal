const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Job = require('../models/Job');
const Application = require('../models/Application');

process.env.JWT_SECRET = randomUUID();
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.SMTP_HOST = '';
const { server, io } = require('../server');

test(
  'real MongoDB: discovery, concurrent submissions, review and closure',
  {
    skip: !process.env.TEST_MONGO_URI && 'Set TEST_MONGO_URI to a disposable local instance',
  },
  async (t) => {
    const dbName = 'hiring_test_' + randomUUID().replaceAll('-', '');
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName });
    t.after(async () => {
      await new Promise((resolve) => io.close(resolve));
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    await Promise.all([User.init(), Job.init(), Application.init()]);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    async function request(path, token, method = 'GET', body, expected = 200) {
      const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      if (expected === null) return res.status;
      assert.equal(res.status, expected, path + ' ' + result.message);
      return result;
    }
    const blocked = await fetch(base + '/auth/logout', {
      method: 'POST',
      headers: { 'X-Session-Mode': 'cookie', Origin: 'https://foreign.invalid' },
    });
    assert.equal(blocked.status, 403);
    const register = (name, role) =>
      request(
        '/auth/register',
        '',
        'POST',
        { name, role, email: name + '@example.org', password: randomUUID() },
        201,
      );
    const owner = await register('Owner', 'recruiter');
    const other = await register('Other', 'recruiter');
    const candidate = await register('Applicant', 'candidate');
    await request('/auth/me', owner.token, 'PATCH', { name: 'North Studio' });
    await request('/auth/me', candidate.token, 'PATCH', { skills: [' C++ ', 'c++'], bio: 'Engineer' });
    const create = (title) =>
      request(
        '/jobs',
        owner.token,
        'POST',
        {
          title,
          description: 'Develop the scheduler.',
          type: 'Internship',
          salary: '₹25,000/month',
          location: 'Pune',
          skillsRequired: ['C++', 'c++', 'SQL'],
        },
        201,
      );
    const jobs = await Promise.all(['Systems', 'Storage', 'Performance'].map(create));
    await Job.collection.updateMany(
      {},
      { $set: { createdAt: new Date(), applicants: [candidate._id] } },
    );
    for (const sort of ['newest', 'oldest']) {
      const path =
        '/jobs?q=C%2B%2B&location=pune&limit=2&days=7&paid=1&type=Contract,Internship&sort=' + sort;
      const first = await request(path);
      assert.equal(first.total, 3);
      assert.equal(first.items.length, 2);
      assert.equal(first.items[0].applicants, undefined);
      const second = await request(path + '&after=' + first.next);
      assert.equal(second.next, null);
      assert.equal(new Set([...first.items, ...second.items].map((job) => job._id)).size, 3);
    }
    assert.equal((await request('/jobs?q=studio&limit=1')).total, 3);
    const jobId = jobs[0]._id;
    const path = '/jobs/' + jobId;
    const apply = (expected) => request('/applications', candidate.token, 'POST', { jobId }, expected);
    await apply(400);
    await User.updateOne(
      { _id: candidate._id },
      { resumeAsset: { publicId: 'private/test', resourceType: 'image' } },
    );
    await request(path + '/save', candidate.token, 'PUT');
    assert.deepEqual((await Promise.all([apply(null), apply(null)])).sort(), [201, 409]);
    const listing = async () =>
      (await request('/jobs/myjobs', owner.token)).find((j) => j._id === jobId);
    assert.equal((await listing()).applicantCount, 1);
    assert.equal((await listing()).pendingCount, 1);
    const [app] = await request('/applications/job/' + jobId, owner.token);
    assert.equal(app.matchScore, 50);
    assert.deepEqual(app.matchedSkills, ['C++']);
    assert.equal(app.resumeAsset, undefined);
    const status = '/applications/' + app._id + '/status';
    const change = { status: 'Shortlisted', previousStatus: 'Applied' };
    await request(status, other.token, 'PUT', change, 404);
    const decision = await request(status, owner.token, 'PUT', change);
    assert.equal(decision.candidateId.name, 'Applicant');
    await request(status, owner.token, 'PUT', change, 409);
    assert.equal((await listing()).pendingCount, 0);
    await request(path, other.token, 'PATCH', { status: 'closed' }, 404);
    await request(path, owner.token, 'DELETE');
    assert.ok((await request(path)).closedAt);
    assert.equal((await request('/jobs?limit=5')).total, 2);
    assert.equal((await request('/jobs/stats', owner.token)).activeJobs, 2);
    assert.ok((await request('/jobs/saved', candidate.token))[0].closedAt);
    const [tracked] = await request('/applications/my', candidate.token);
    assert.equal(tracked.status, 'Shortlisted');
    assert.equal(tracked.jobId.title, jobs[0].title);
    assert.ok(tracked.jobId.closedAt);
    const late = await register('Late', 'candidate');
    await request('/applications', late.token, 'POST', { jobId }, 409);
    await request(path, owner.token, 'PATCH', { status: 'open' });
    assert.equal((await request('/jobs?limit=1')).total, 3);
  },
);
