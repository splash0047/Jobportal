const { randomUUID } = require('node:crypto');
const Job = require('../models/Job');
const FeedState = require('../models/FeedState');
const { loadBoard, sources } = require('./feeds');

const minute = 60000;
const interval = () =>
  Math.min(360, Math.max(30, Number(process.env.CAREER_SYNC_MINUTES) || 60)) * minute;
const boardId = (board) => board.provider + ':' + board.slug;

async function saveSnapshot(board, { jobs, complete }, now = new Date()) {
  const returning = jobs.length
    ? await Job.distinct('external.key', {
        'external.key': { $in: jobs.map((j) => j.external.key) },
        closedAt: { $ne: null },
      })
    : [];
  const reopened = new Set(returning);
  const operations = jobs.map((job) => {
    const { external, ...fields } = job;
    const expiresAt = new Date(
      Math.min(+now + 24 * 60 * minute, external.deadline?.getTime() ?? Infinity),
    );
    return {
      updateOne: {
        filter: { 'external.key': external.key },
        update: {
          $set: {
            ...fields,
            fingerprint: require('./quality').fingerprint(job) || null,
            feeWarning: require('./quality').feeWarning(job.description),
            ...(reopened.has(external.key) ? { reopenedAt: now } : {}),
            eligibility: fields.eligibility || null,
            external: { ...external, expiresAt },
            closedAt: null,
            updatedAt: now,
          },
          $setOnInsert: { firstSeenAt: now, createdAt: external.publishedAt || now },
        },
        upsert: true,
        timestamps: false,
      },
    };
  });
  if (operations.length) await Job.bulkWrite(operations, { ordered: false, timestamps: false });
  // A search page, a failed download or a partially parsed feed is never a deletion list.
  // Two complete snapshots must agree before we retire an absent posting.
  if (complete) {
    const absent = {
      'external.provider': board.provider,
      'external.board': board.slug,
      closedAt: null,
      'external.key': { $nin: jobs.map((j) => j.external.key) },
    };
    await Job.updateMany(
      { ...absent, 'external.missingSince': { $ne: null } },
      { $set: { closedAt: now } },
    );
    await Job.updateMany(
      { ...absent, 'external.missingSince': null },
      { $set: { 'external.missingSince': now } },
    );
  }
}

async function refreshBoard(board, { load = loadBoard, force = false } = {}) {
  const id = boardId(board),
    lease = randomUUID(),
    start = new Date();
  const free = {
    _id: id,
    $and: [{ $or: [{ leaseUntil: null }, { leaseUntil: { $lte: start } }] }],
  };
  // Manual runs may bypass the normal interval for public ATS boards, never the Jooble quota.
  if (!force || board.provider === 'Jooble')
    free.$and.push({ $or: [{ nextRunAt: null }, { nextRunAt: { $lte: start } }] });
  try {
    await FeedState.findOneAndUpdate(
      free,
      {
        $set: {
          lease,
          leaseUntil: new Date(+start + 5 * minute),
          startedAt: start,
          status: 'syncing',
          nextRunAt: new Date(+start + interval()),
        },
      },
      { upsert: true },
    );
  } catch (error) {
    if (error.code === 11000) return { id, status: 'skipped' };
    throw error;
  }
  let outcome;
  try {
    const snapshot = await load(board);
    if (!(await FeedState.exists({ _id: id, lease, leaseUntil: { $gt: new Date() } })))
      throw new Error('Lease lost');
    await saveSnapshot(board, snapshot);
    outcome = {
      succeededAt: new Date(),
      count: snapshot.jobs.length,
      rejected: snapshot.rejected,
      status: snapshot.rejected ? 'partial' : 'ok',
    };
  } catch {
    outcome = {
      failedAt: new Date(),
      status: 'failed',
      nextRunAt: new Date(Date.now() + (board.provider === 'Jooble' ? interval() : 15 * minute)),
    };
  }
  outcome.durationMs = Date.now() - start;
  await FeedState.updateOne(
    { _id: id, lease },
    { $set: outcome, $unset: { lease: 1, leaseUntil: 1 } },
  );
  console.log(JSON.stringify({ event: 'career_sync', id, ...outcome }));
  return { id, ...outcome };
}

async function syncAll(options) {
  let boards = sources();
  // Keep memory and simultaneous requests bounded even for large boards.
  if (options?.deadline) {
    const states = await FeedState.find({}).select('nextRunAt').lean();
    const due = new Map(states.map((s) => [s._id, +s.nextRunAt || 0]));
    if (!options.force)
      boards = boards.filter((board) => (due.get(boardId(board)) || 0) <= Date.now());
    boards.sort((a, b) => (due.get(boardId(a)) || 0) - (due.get(boardId(b)) || 0));
  }
  const outcomes = [];
  let cursor = 0;
  async function worker() {
    while (cursor < boards.length && (!options?.deadline || Date.now() + 1000 < options.deadline)) {
      const i = cursor++;
      try {
        outcomes[i] = await refreshBoard(
          boards[i],
          options?.deadline
            ? {
                ...options,
                load: (board) =>
                  loadBoard(board, {
                    timeout: Math.max(500, Math.min(12000, options.deadline - Date.now())),
                  }),
              }
            : options,
        );
      } catch {
        outcomes[i] = { id: boardId(boards[i]), status: 'failed' };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, boards.length) }, worker));
  return outcomes;
}

function startScheduler(state) {
  if (process.env.CAREER_SYNC === 'off') return () => {};
  state.firstSync = true;
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      const reports = await syncAll();
      state.feedStatus = (await health()).map((s) => ({ id: s._id, status: s.status }));
      if (reports.some((r) => r.status === 'failed'))
        console.warn('One or more career feeds failed. See /health/feeds.');
    } catch {
      console.error('Cannot refresh career feeds');
    } finally {
      running = false;
      state.firstSync = false;
    }
  }
  tick();
  const timer = setInterval(tick, 5 * minute);
  timer.unref();
  return () => clearInterval(timer);
}

async function health() {
  const states = await FeedState.find({}).select('-lease -leaseUntil').lean();
  return sources().map((board) => {
    const id = boardId(board);
    const item = states.find((s) => s._id === id);
    if (!item) return { _id: id, status: 'pending' };
    const stale = Date.now() - (item.succeededAt || item.startedAt).getTime() > 2 * interval();
    return { ...item, status: stale ? 'stale' : item.status };
  });
}

if (require.main === module) {
  require('dotenv').config();
  const mongoose = require('mongoose');
  (async () => {
    await require('../config/db')();
    const results = await syncAll({ force: true });
    console.log(JSON.stringify(results));
    if (!results.length || results.some((r) => ['failed', 'partial'].includes(r.status)))
      process.exitCode = 1;
  })()
    .catch(() => {
      console.error('Job sync failed');
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
module.exports = { startScheduler, syncAll, saveSnapshot, refreshBoard, health };
