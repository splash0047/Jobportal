// Opt-in, disposable local Mongo only. Never send test writes to production.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const uri = new URL(process.env.TEST_MONGO_URI);
if (!['localhost', '127.0.0.1'].includes(uri.hostname) || uri.protocol !== 'mongodb:')
  throw Error('Use disposable localhost MongoDB');
const dbName = 'load_' + randomUUID().replaceAll('-', '');
Object.assign(process.env, {
  JWT_SECRET: randomUUID(),
  CLIENT_ORIGIN: 'http://localhost:5173',
  CAREER_SYNC: 'off',
  SMTP_HOST: '',
});
const { server, io } = require('../server');
const Job = require('../models/Job');
const User = require('../models/User');
const generate = require('../utils/generateToken');
const { syncAll } = require('../careers/sync');
async function run() {
  await mongoose.connect(uri.href, { dbName });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  if (process.env.LOAD_LIVE === 'yes') {
    const feeds = await syncAll({ force: true });
    console.log('Successful feeds', feeds.filter((f) => f.status === 'ok').length);
    assert((await Job.countDocuments()) > 0);
  } else {
    const recruiterId = new mongoose.Types.ObjectId();
    await Job.insertMany(
      Array.from({ length: 1200 }, (_, i) => ({
        recruiterId,
        title: 'Engineer ' + i,
        description: 'Build backend services with React',
        location: i % 3 ? 'Pune' : 'Mumbai',
        skillsRequired: ['React', 'SQL'],
      })),
    );
  }
  const user = await User.create({
    name: 'Load check',
    email: 'load@example.org',
    password: randomUUID(),
    profile: { skills: ['SQL'] },
  });
  const token = generate(user._id, 0);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const paths = [
    'jobs?limit=12',
    'jobs?location=Pune&limit=12',
    'jobs?q=Engineer&full=1&limit=12',
    'jobs?drive=all&limit=12',
    'career/dashboard',
  ];
  const times = [];
  let cursor = 0;
  async function worker() {
    while (cursor < 100) {
      const path = paths[cursor++ % paths.length],
        start = performance.now();
      const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(20000),
      });
      assert.equal(r.status, 200, path);
      const data = await r.json();
      assert(Number.isInteger(data.total ?? data.size));
      times.push(performance.now() - start);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  times.sort((a, b) => a - b);
  console.log({
    jobs: await Job.countDocuments(),
    requests: times.length,
    concurrency: 6,
    medianMs: Math.round(times[49]),
    p95Ms: Math.round(times[94]),
    maxMs: Math.round(times.at(-1)),
  });
}
run()
  .catch((err) => {
    console.error(err.name, err.code, err.actual, err.expected);
    process.exitCode = 1;
  })
  .finally(async () => {
    io.close();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
