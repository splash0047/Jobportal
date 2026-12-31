const { createHash } = require('node:crypto');
const { applicationUrl, sources } = require('./feeds');
const Job = require('../models/Job');

// Only coalesce across providers, with identical employer, role, location,
// and a sufficiently long identical excerpt. Keep every original record.
function fingerprint(job) {
  if (!job.external || job.description?.length < 160) return;
  const text = [job.external.company, job.title, job.location, job.description]
    .map((s) => s.toLowerCase().replace(/\s+/g, ' ').trim())
    .join('\n');
  return createHash('sha256').update(text).digest('hex');
}
function feeWarning(text) {
  return /\b(?:pay (?:a |an |the )?(?:registration|interview|processing|application|training) fee|refundable (?:security )?deposit|payment (?:is )?required to (?:apply|interview))\b/i.test(
    text,
  );
}
async function deduplicate() {
  const rows = await Job.find({
    closedAt: null,
    hiddenAt: null,
    'external.expiresAt': { $gt: new Date() },
    fingerprint: { $type: 'string' },
  })
    .select('fingerprint duplicateOf external.provider')
    .sort({ _id: 1 })
    .limit(5000)
    .lean();
  const first = new Map(),
    writes = [];
  for (const row of rows) {
    const leader = first.get(row.fingerprint);
    if (!leader) first.set(row.fingerprint, row);
    const id = leader && leader.external.provider !== row.external.provider ? leader._id : null;
    if (String(row.duplicateOf || null) !== String(id))
      writes.push({
        updateOne: { filter: { _id: row._id }, update: { $set: { duplicateOf: id } } },
      });
  }
  if (writes.length) await Job.bulkWrite(writes);
  return writes.length;
}
async function inspect(external, request = fetch) {
  const board = sources({}).find(
    (b) => b.provider === external.provider && b.slug === external.board,
  );
  if (!board || applicationUrl(board, external.postingId, external.applyUrl) !== external.applyUrl)
    return 'unknown';
  try {
    const response = await request(external.applyUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(3500),
    });
    await response.body?.cancel();
    if ([404, 410].includes(response.status)) return 'missing';
    return response.status === 200 ? 'reachable' : 'unknown';
  } catch {
    return 'unknown';
  }
}
async function checkLinks({ deadline = Infinity, request = fetch } = {}) {
  const now = new Date();
  const rows = await Job.find({
    closedAt: null,
    hiddenAt: null,
    'external.expiresAt': { $gt: now },
    $or: [
      { 'linkCheck.checkedAt': null },
      { 'linkCheck.checkedAt': { $lt: new Date(+now - 12 * 3600000) } },
    ],
  })
    .select('external linkCheck')
    .sort({ 'linkCheck.checkedAt': 1, _id: 1 })
    .limit(12)
    .lean();
  let checked = 0;
  for (let i = 0; i < rows.length && Date.now() + 4000 < deadline; i += 4) {
    const operations = await Promise.all(
      rows.slice(i, i + 4).map(async (row) => {
        const status = await inspect(row.external, request);
        const failures =
          status === 'missing'
            ? (row.linkCheck?.failures || 0) + 1
            : status === 'reachable'
              ? 0
              : row.linkCheck?.failures || 0;
        return {
          updateOne: {
            filter: { _id: row._id, 'external.applyUrl': row.external.applyUrl },
            update: { $set: { linkCheck: { status, failures, checkedAt: now } } },
            timestamps: false,
          },
        };
      }),
    );
    await Job.bulkWrite(operations);
    checked += operations.length;
  }
  return checked;
}
module.exports = { feeWarning, inspect, checkLinks, deduplicate, fingerprint };
