const test = require('node:test');
const assert = require('node:assert/strict');
const { MongoClient, ObjectId } = require('mongodb');
const { randomBytes, randomUUID } = require('node:crypto');
const { backup, restore } = require('../ops/snapshot');
const mongoose = require('mongoose');
const { MongoStore } = require('../middleware/limits');
test(
  'independent functions share counters and restore verifies data, binaries, indexes and invalidates sessions',
  { skip: !process.env.TEST_MONGO_URI },
  async (t) => {
    const client = new MongoClient(process.env.TEST_MONGO_URI);
    const id = randomUUID(),
      from = client.db('original_' + id),
      to = client.db('restore_' + id);
    t.after(async () => {
      await mongoose.disconnect();
      await from.dropDatabase();
      await to.dropDatabase();
      await client.close();
    });
    process.env.JWT_SECRET = randomUUID();
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: from.databaseName });
    const stores = [new MongoStore('login'), new MongoStore('login')];
    for (const store of stores) store.init({ windowMs: 900000 });
    const hits = await Promise.all(
      Array.from({ length: 25 }, (_, i) => stores[i % 2].increment('127.0.0.1')),
    );
    assert.equal(Math.max(...hits.map((r) => r.totalHits)), 25);
    const user = new ObjectId(),
      key = randomBytes(32);
    await from.collection('users').createIndex({ email: 1 }, { unique: true });
    await from.collection('users').insertOne({
      _id: user,
      email: 'private@example.org',
      sessionVersion: 5,
      digest: { enabled: true },
      reset: { attempts: 2 },
    });
    await from.collection('resumes').insertOne({ owner: user, pdf: Buffer.from('private pages') });
    await require('../models/Job').init();
    await from.collection('jobs').insertOne({ title: 'Apprentice', description: 'Engineering' });
    const file = await backup(from, key);
    assert(!file.includes('private@example.org'));
    await assert.rejects(restore(to, randomBytes(32), file));
    assert.equal(await restore(to, key, file), 3);
    assert.equal(
      await to.collection('jobs').countDocuments({ $text: { $search: 'Apprentice' } }),
      1,
    );
    const account = await to.collection('users').findOne({ _id: user });
    assert.equal(account.sessionVersion, 6);
    assert(!account.digest && !account.reset);
    assert.equal(
      (await to.collection('resumes').findOne({ owner: user })).pdf.value().toString(),
      'private pages',
    );
    await assert.rejects(to.collection('users').insertOne({ email: account.email }), {
      code: 11000,
    });
    await assert.rejects(restore(to, key, file), /empty/);
  },
);
