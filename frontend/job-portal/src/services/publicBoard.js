import axios from 'axios';

export const publicBoard = import.meta.env.VITE_PUBLIC_BOARD === 'true';

// Coalesce reads from the board, alert badge and tracker. Aborting one
// subscriber must not cancel a shared request for another screen.
let cache, pending;
async function snapshot() {
  if (cache?.until > Date.now()) return cache.data;
  pending ??= axios
    .get('/.netlify/functions/careers', { timeout: 28000 })
    .then(({ data }) => {
      if (!Array.isArray(data?.jobs)) throw new Error('Invalid feed response');
      cache = { data, until: Date.now() + 60000 };
      return data;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

function matchesSearch(j, params) {
  const matches = (value, term) =>
    !term || String(value).toLowerCase().includes(term.toLowerCase());
  const e = j.external;
  return (
    [j.title, e.company, ...e.topics].some((v) => matches(v, params.q)) &&
    [j.location, e.workplace].some((v) => matches(v, params.location)) &&
    (!params.skill || e.topics.some((v) => matches(v, params.skill))) &&
    (!params.drive || j.drives?.some((d) => params.drive === 'all' || params.drive === d.tag)) &&
    (!params.batch ||
      j.criteria?.some((c) => c.key === 'year' && c.values.includes(params.batch))) &&
    (!params.level || params.level === j.eligibility?.level) &&
    (!params.source || e.provider === params.source) &&
    (!params.type || params.type.split(',').includes(j.type)) &&
    (!params.days || Date.parse(e.publishedAt) >= Date.now() - Number(params.days) * 86400000) &&
    (!params.paid || j.salary)
  );
}

function localCareer({ url, method = 'get', params = {}, data }, jobs, partial) {
  const [, , kind, id] = url.split('/');
  const key = 'workflow-preview-v1-' + kind;
  const records = JSON.parse(localStorage.getItem(key) || '[]');
  const save = (next) => {
    localStorage.setItem(key, JSON.stringify(next));
    return { data: { saved: true } };
  };
  const fail = (message) => {
    throw Object.assign(new Error(), { response: { status: 409, data: { message } } });
  };
  const current = records.find((r) => r._id === id);
  if (method === 'delete') return save(records.filter((r) => r._id !== id));
  if (kind === 'alerts') {
    if (method === 'get')
      return {
        data: records.map(({ _id, filters, seen, incomplete, startedAt }) => {
          const known = new Set(seen);
          const fresh = jobs.filter(
            (j) =>
              !known.has(j._id) &&
              matchesSearch(j, filters) &&
              (!incomplete || Date.parse(j.external.publishedAt) > startedAt),
          );
          return {
            _id,
            filters,
            through: fresh.map((j) => j._id),
            count: fresh.length,
            matches: fresh.slice(0, 5),
            partial: partial || incomplete,
          };
        }),
      };
    if (method === 'post') {
      if (
        records.length >= 10 ||
        records.some((r) => JSON.stringify(r.filters) === JSON.stringify(params))
      )
        fail('Search already followed or ten alerts saved.');
      return save([
        ...records,
        {
          _id: crypto.randomUUID(),
          filters: params,
          seen: jobs.map((j) => j._id),
          startedAt: Date.now(),
          incomplete: partial,
        },
      ]);
    }
    if (!current) fail('Alert unavailable.');
    if (!partial) current.incomplete = false;
    current.seen = [...new Set([...current.seen, ...data.through])].slice(-10000);
    return save(records);
  }
  if (method === 'get')
    return {
      data: records.map((record) => ({
        ...record,
        available: jobs.some((j) => j._id === record._id),
      })),
    };
  if (method === 'put') {
    const job = jobs.find((j) => j._id === id);
    if (!job) fail('Opening unavailable.');
    if (current) return { data: { tracked: true } };
    return save([
      {
        _id: id,
        job: {
          _id: id,
          title: job.title,
          location: job.location,
          external: { company: job.external.company },
        },
        createdAt: new Date(),
        status: 'Applied',
      },
      ...records,
    ]);
  }
  if (!current) fail('Application unavailable.');
  current.status = data.status;
  return save(records);
}

export async function previewRequest(options, signal) {
  const { url, params = {} } = options;
  // Local records can still be edited if every provider is down.
  if (url.startsWith('/career/') && options.method === 'delete')
    return localCareer(options, [], true);
  const data = await snapshot().catch((error) => {
    if (url.startsWith('/career/tracker') && options.method !== 'put')
      return { jobs: [], unavailable: ['All providers'] };
    throw error;
  });
  signal.throwIfAborted();
  const jobs = data.jobs.filter(
    (j) =>
      Date.parse(j.external.checkedAt) > Date.now() - 3600000 &&
      (!j.external.deadline || Date.parse(j.external.deadline) > Date.now()),
  );
  if (url.startsWith('/career/')) return localCareer(options, jobs, !!data.unavailable?.length);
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
  const direction = params.sort === 'oldest' ? 1 : -1;
  const ordered = jobs
    .filter((j) => matchesSearch(j, params))
    .sort(
      (a, b) =>
        direction *
        (Date.parse(a.createdAt) - Date.parse(b.createdAt) || a._id.localeCompare(b._id)),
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
      companies: new Set(ordered.map((j) => j.external.company)).size,
      next: page.length > items.length ? cursor(items.at(-1)) : null,
      unavailable: data.unavailable,
      delayed: data.delayed,
    },
  };
}
