import axios from 'axios';

export const publicBoard = import.meta.env.VITE_PUBLIC_BOARD === 'true';

// Only for the small, read-only set of company boards in a deploy preview.
// In the full application MongoDB handles search and pagination.
export async function previewRequest({ url, params = {} }, signal) {
  const { data } = await axios.get('/.netlify/functions/careers', { signal, timeout: 18000 });
  if (!Array.isArray(data?.jobs)) throw new Error('Invalid feed response');
  const jobs = data.jobs.filter(
    (job) => !job.external.deadline || Date.parse(job.external.deadline) > Date.now(),
  );
  if (url !== '/jobs') {
    const job = jobs.find((j) => url === '/jobs/' + j._id);
    if (!job)
      throw Object.assign(new Error(), {
        response: {
          status: 404,
          data: {
            message: 'This opening is no longer listed. Return to the board to check other roles.',
          },
        },
      });
    return { data: job };
  }
  const matches = (value, term) => !term || String(value).toLowerCase().includes(term.toLowerCase());
  const direction = params.sort === 'oldest' ? 1 : -1;
  const ordered = jobs
    .filter((j) => {
      const e = j.external;
      return (
        matches([j.title, e.company, ...e.topics].join(' '), params.q) &&
        matches([j.location, e.workplace].join(' '), params.location) &&
        matches(e.topics.join(' '), params.skill) &&
        (!params.source || e.provider === params.source) &&
        (!params.type || params.type.split(',').includes(j.type)) &&
        (!params.days || Date.parse(e.publishedAt) >= Date.now() - Number(params.days) * 86400000) &&
        (!params.paid || j.salary)
      );
    })
    .sort(
      (a, b) =>
        direction * (Date.parse(a.createdAt) - Date.parse(b.createdAt) || a._id.localeCompare(b._id)),
    );
  const cursor = (j) => Date.parse(j.createdAt) + '_' + j._id;
  const page = params.after
    ? ordered.filter((j) => direction * cursor(j).localeCompare(params.after) > 0)
    : ordered;
  const items = page.slice(0, params.limit);
  return {
    data: {
      items,
      total: ordered.length,
      next: page.length > items.length ? cursor(items.at(-1)) : null,
      unavailable: data.unavailable,
    },
  };
}
