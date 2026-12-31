// Public, read-only discovery for Netlify deploy previews. No credentials or DB required.
// Never include Jooble here. Its country-specific quota belongs to the scheduled importer.
import { createHash } from 'node:crypto';
import feeds from '../../../../backend/careers/feeds.js';

let pending;
let cached;
async function snapshot() {
  const boards = feeds.sources({ CAREER_BOARDS: process.env.CAREER_BOARDS });
  const results = await Promise.allSettled(
    boards.map((board) => feeds.loadBoard(board, { timeout: 12000 })),
  );
  const succeeded = results.filter((r) => r.status === 'fulfilled');
  if (!succeeded.length) throw new Error('No career feeds available');
  const jobs = succeeded
    .flatMap((result) => result.value.jobs)
    .map((job) => ({
      ...job,
      _id: createHash('sha256').update(job.external.key).digest('hex').slice(0, 24),
      createdAt: job.external.publishedAt || job.external.checkedAt,
    }));
  return {
    jobs,
    unavailable: boards
      .filter((_, i) => results[i].status === 'rejected' || results[i].value.rejected)
      .map((board) => board.company),
  };
}
export default async function careers(request) {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  try {
    if (!cached || Date.now() > cached.refreshAt) {
      pending ??= snapshot()
        .then((data) => {
          cached = { data, refreshAt: Date.now() + 300000 };
        })
        .finally(() => {
          pending = null;
        });
      await pending;
    }
    return Response.json(cached.data, {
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
