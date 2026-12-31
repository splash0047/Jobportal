// Public boards only. No database credentials or Jooble quota in previews.
import { createHash } from 'node:crypto';
import feeds from '../../../../backend/careers/feeds.js';
import preload from '../preload.json' with { type: 'json' };

let pending;
let cached = preload.jobs ? preload : null;
const hour = 3600000;
const boards = () => feeds.sources({ CAREER_BOARDS: process.env.CAREER_BOARDS });

export async function publicSnapshot(build = false) {
  const active = boards();
  const results = new Map();
  const deadline = Date.now() + (build ? 180000 : 22000);
  let cursor = 0;
  async function worker() {
    while (cursor < active.length && Date.now() < deadline) {
      const board = active[cursor++];
      try {
        const value = await feeds.loadBoard(board, {
          timeout: Math.max(1, Math.min(build ? 30000 : 15000, deadline - Date.now())),
        });
        results.set(board.slug, value);
      } catch {
        // Include failures below without exposing any upstream errors.
      }
    }
  }
  await Promise.all(Array.from({ length: build ? 5 : 10 }, worker));
  const jobs = [],
    unavailable = [],
    delayed = [];
  for (const board of active) {
    const result = results.get(board.slug);
    if (!result) {
      // A successful empty response always retires the previous listings.
      const recent =
        cached?.jobs.filter(
          (j) =>
            j.external.board === board.slug &&
            new Date(j.external.checkedAt).getTime() > Date.now() - hour &&
            (!j.external.deadline || Date.parse(j.external.deadline) > Date.now()),
        ) || [];
      if (recent.length) {
        delayed.push(board.company);
        jobs.push(...recent);
      } else unavailable.push(board.company);
      continue;
    }
    if (result.rejected) unavailable.push(board.company);
    for (const job of result.jobs)
      jobs.push({
        ...job,
        _id: createHash('sha256').update(job.external.key).digest('hex').slice(0, 24),
        createdAt: job.external.publishedAt || job.external.checkedAt,
      });
  }
  if (!results.size && !jobs.length) throw new Error('No career feeds available');
  return {
    jobs,
    unavailable,
    delayed,
    generatedAt: Date.now(),
    selection: active.map((b) => b.slug).join(','),
  };
}

export default async function careers(request) {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  try {
    if (
      !cached ||
      Date.now() - cached.generatedAt >= 300000 ||
      cached.selection !==
        boards()
          .map((b) => b.slug)
          .join(',')
    ) {
      pending ??= publicSnapshot()
        .then((data) => {
          cached = data;
        })
        .finally(() => {
          pending = null;
        });
      await pending;
    }
    return Response.json(cached, {
      headers: {
        'Cache-Control': 'public, max-age=60',
        'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
      },
    });
  } catch {
    return Response.json(
      { message: 'Career feeds are unavailable. Try again shortly.' },
      { status: 503 },
    );
  }
}
