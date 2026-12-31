// Local operator command. Use a quiet maintenance window, with writes paused.
// Keep the archive and its independently generated 32-byte key separate.
const { MongoClient, BSON } = require('mongodb');
const { randomBytes, createCipheriv, createDecipheriv } = require('node:crypto');
const fs = require('node:fs/promises');
const { gzipSync, gunzipSync } = require('node:zlib');
const magic = Buffer.from('WORKFLOW1');
async function backup(db, key) {
  const collections = [];
  for (const { name } of await db.listCollections({ type: 'collection' }).toArray()) {
    if (
      name.startsWith('system.') ||
      ['requestwindows', 'mailbudgets', 'feedstates', 'incidents'].includes(name)
    )
      continue;
    const source = db.collection(name);
    const indexes = (await source.indexes())
      .filter((i) => i.name !== '_id_')
      .map((i) => {
        const copy = { ...i };
        delete copy.v;
        delete copy.ns;
        return copy;
      });
    const documents = await source.find({}, { promoteBuffers: false }).toArray();
    collections.push({ name, indexes, documents });
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = gzipSync(BSON.serialize({ createdAt: new Date(), collections }));
  const payload = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([magic, iv, cipher.getAuthTag(), payload]);
}
async function restore(db, key, file) {
  if (!db.databaseName.startsWith('restore_') || (await db.listCollections().hasNext()))
    throw Error('Restore requires an empty restore_ database');
  if (!file.subarray(0, magic.length).equals(magic)) throw Error('Wrong archive type');
  const data = file.subarray(magic.length);
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  const binary = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
  const { collections } = BSON.deserialize(gunzipSync(binary));
  for (const { name, indexes, documents } of collections) {
    const target = await db.createCollection(name);
    if (indexes.length) await target.createIndexes(indexes);
    if (name === 'users')
      for (const user of documents) {
        user.sessionVersion = (user.sessionVersion || 0) + 1;
        delete user.reset;
        delete user.verification;
        // Require fresh opt-in after recovery to avoid resurrecting unsubscribes.
        delete user.digest;
        delete user.push;
      }
    if (documents.length) await target.insertMany(documents);
    if ((await target.countDocuments()) !== documents.length)
      throw Error('Restore verification failed');
  }
  return collections.length;
}
if (require.main === module) {
  (async () => {
    const [action, path] = process.argv.slice(2);
    const { BACKUP_KEY, SNAPSHOT_URI } = process.env;
    if (
      !/^[a-f0-9]{64}$/i.test(BACKUP_KEY || '') ||
      !SNAPSHOT_URI ||
      !path ||
      !['backup', 'restore'].includes(action)
    )
      throw Error('Invalid configuration');
    const client = new MongoClient(SNAPSHOT_URI),
      key = Buffer.from(BACKUP_KEY, 'hex');
    try {
      const db = client.db();
      if (action === 'backup')
        await fs.writeFile(path, await backup(db, key), { mode: 0o600, flag: 'wx' });
      else console.log('Verified collections', await restore(db, key, await fs.readFile(path)));
    } finally {
      await client.close();
    }
  })().catch(() => {
    console.error('Snapshot operation failed. Check key, target, privileges and file.');
    process.exitCode = 1;
  });
}
module.exports = { backup, restore };
