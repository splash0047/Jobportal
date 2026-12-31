const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const User = require('../models/User');
const Job = require('../models/Job');
const jobRoutes = require('../routes/jobRoutes');

test('job search validates query shape and treats metacharacters literally', async () => {
  const originalFind = Job.find;
  const originalDistinct = User.distinct;
  User.distinct = async () => [];
  const filters = [];
  Job.find = (filter) => {
    filters.push(filter);
    return {
      select() {
        return this;
      },
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      populate: async () => [],
    };
  };
  const app = express();
  app.set('query parser', 'extended');
  app.use('/jobs', jobRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.on('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/jobs`;
  try {
    for (const query of [
      'limit=0',
      'limit=51',
      'after=bad',
      'type[]=Contract',
      'days=3',
      'q[]=a&q[]=b',
      'location[$ne]=x',
      `skill=${'x'.repeat(201)}`,
    ]) {
      const response = await fetch(`${base}?${query}`);
      assert.equal(response.status, 400);
    }
    assert.equal(filters.length, 0);
    const response = await fetch(
      `${base}?${new URLSearchParams({ q: ' C++ (junior) ', skill: 'node.js' })}`,
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), []);
    assert.equal(filters[0].$or[0].title.$regex, 'C\\+\\+ \\(junior\\)');
    assert.equal(filters[0].$and[1].$or[0].skillsRequired.$regex, 'node\\.js');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Job.find = originalFind;
    User.distinct = originalDistinct;
  }
});
