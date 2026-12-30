const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');

test('password save middleware remains compatible with the database driver upgrade', async () => {
    const originalInsert = User.collection.insertOne;
    const originalUpdate = User.collection.updateOne;
    const writes = [];
    User.collection.insertOne = async document => {
        writes.push(document);
        return { acknowledged: true, insertedId: document._id };
    };
    User.collection.updateOne = async (_filter, update) => {
        writes.push(update);
        return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    };
    try {
        const user = new User({ name: 'Test', email: 'test@example.com', password: 'test-only-password' });
        await user.save();
        const firstHash = user.password;
        assert.notEqual(firstHash, 'test-only-password');
        assert.equal(await user.matchPassword('test-only-password'), true);
        assert.equal(await user.matchPassword('wrong'), false);
        assert.equal(writes[0].password, firstHash);
        user.profile.bio = 'Updated bio';
        await user.save();
        assert.equal(user.password, firstHash);
        user.password = 'replacement-test-password';
        await user.save();
        assert.notEqual(user.password, firstHash);
        assert.equal(await user.matchPassword('replacement-test-password'), true);
        assert.equal(writes.length, 3);
    } finally {
        User.collection.insertOne = originalInsert;
        User.collection.updateOne = originalUpdate;
    }
});
