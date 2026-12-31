// Shared by the MongoDB importer and the read-only Netlify preview.
// Only operators choose boards. A request can never supply an upstream URL.

const early = require('./earlyCareers');
const eligibility = require('./eligibility');
const boards = require('./boards.json');

function sources(env = process.env) {
  const selected = (env.CAREER_BOARDS || undefined)
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const active = boards.filter((b) => !selected || selected.includes(b.slug));
  if (env.JOOBLE_IN_KEY) active.push({ provider: 'Jooble', slug: 'india', company: null });
  return active;
}

function requestFor({ provider, slug }, env) {
  switch (provider) {
    case 'Amazon':
      return [
        'https://www.amazon.jobs/en/search.json?base_query=intern&country=IND&result_limit=100',
      ];
    case 'Greenhouse':
      return ['https://boards-api.greenhouse.io/v1/boards/' + slug + '/jobs?content=true'];
    case 'Lever':
      return ['https://api.lever.co/v0/postings/' + slug + '?mode=json'];
    case 'Ashby':
      return ['https://api.ashbyhq.com/posting-api/job-board/' + slug];
    case 'Jooble': {
      if (!env.JOOBLE_IN_KEY) throw new Error('Jooble India is not configured');
      return [
        'https://in.jooble.org/api/' + encodeURIComponent(env.JOOBLE_IN_KEY),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            keywords: env.JOOBLE_KEYWORDS || 'software engineer',
            location: env.JOOBLE_LOCATION || 'Pune',
            page: 1,
          }),
        },
      ];
    }
    default:
      throw new Error('Unknown provider');
  }
}

const hosts = {
  Amazon: ['www.amazon.jobs'],
  Unstop: ['unstop.com'],
  Greenhouse: [
    'boards.greenhouse.io',
    'boards.eu.greenhouse.io',
    'job-boards.greenhouse.io',
    'job-boards.eu.greenhouse.io',
  ],
  Lever: ['jobs.lever.co', 'jobs.eu.lever.co'],
  Ashby: ['jobs.ashbyhq.com'],
  Jooble: ['in.jooble.org', 'jooble.org'],
};
function applicationUrl(board, id, raw) {
  const { provider, slug } = board;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !hosts[provider]?.includes(url.hostname)
  )
    return null;
  const path = url.pathname.replace(/\/$/, '');
  const root = '/' + slug + '/';
  if (provider === 'Greenhouse') {
    if (path !== root + 'jobs/' + id) return null;
    // Keep the provider's regional board and job ID, without third-party parameters.
    url.hostname = url.hostname.replace(/^boards\./, 'job-boards.');
  } else if (provider === 'Ashby') {
    if (path !== root + id + '/application') return null;
  } else if (provider === 'Lever') {
    if (path !== root + id + '/apply') return null;
  } else if (provider === 'Amazon') {
    const match = /^\/en\/jobs\/(\d+)\/[a-z0-9-]+$/i.exec(path);
    if (!match || match[1] !== id) return null;
  } else if (provider === 'Unstop') {
    const match = /^\/(?:jobs|internships)\/[a-z0-9-]+-(\d+)$/i.exec(path);
    if (!match || match[1] !== id) return null;
  } else if (provider === 'Jooble') {
    if (!/^\/(?:jdp|desc)\/-?\d+$/.test(path)) return null;
    return url.href;
  }
  url.search = '';
  url.hash = '';
  return url.href;
}

function plain(text) {
  if (typeof text !== 'string') return '';
  const entities = {
    amp: '&',
    nbsp: ' ',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    rsquo: '’',
    lsquo: '‘',
    ndash: '–',
    mdash: '—',
    bull: '•',
  };
  const decode = (value) =>
    value.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, key) => {
      if (key[0] !== '#') return Object.hasOwn(entities, key) ? entities[key] : m;
      const n = Number(key.slice(1).replace(/^x/i, '0x'));
      return Number.isInteger(n) && n > 0 && n <= 1114111 ? String.fromCodePoint(n) : '';
    });
  // Text only. This is never used as HTML.
  return decode(decode(text.slice(0, 100000)))
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|h\d|li)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n\s*/g, '\n')
    .trim();
}

function excerpt(value) {
  const text = plain(value);
  if (text.length <= 950) return text;
  return text.slice(0, 950).replace(/\s+\S*$/, '') + '…';
}
function jobType(value, title) {
  if (/\bintern(ship)?\b/i.test(title)) return 'Internship';
  return (
    {
      fulltime: 'Full-time',
      parttime: 'Part-time',
      contract: 'Contract',
      intern: 'Internship',
      internship: 'Internship',
    }[String(value).toLowerCase().replace(/[\s-]/g, '')] || 'Unspecified'
  );
}
function validDate(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time >= 1e12 ? new Date(time) : null;
}
function inIndia(row, location) {
  const country = row.country || row.address?.postalAddress?.addressCountry;
  if (country) return /^(IN|India)$/i.test(country);
  return /\b(india|hyderabad|pune|bangalore|bengaluru|mumbai|gurugram|gurgaon|noida|delhi|chennai|kolkata|ahmedabad|jaipur|kochi)\b/i.test(
    location,
  );
}
const tech = [
  'JavaScript',
  'TypeScript',
  'React',
  'Node.js',
  'Java',
  'Python',
  'C++',
  'C#',
  'Golang',
  'SQL',
  'MongoDB',
  'PostgreSQL',
  'Spring Boot',
  'AWS',
  'Azure',
  'Kubernetes',
  'Docker',
  'Machine Learning',
  'LLM',
  'TensorFlow',
  'PyTorch',
  'Linux',
  'Salesforce',
  'DevOps',
];
const terms = tech.map((skill) => [
  skill,
  new RegExp('(?:^|[^a-z0-9])' + skill.replace(/[+.]/g, '\\$&') + '(?![a-z0-9])', 'i'),
]);

function normalize(board, row, now) {
  const { provider, slug } = board;
  if (!row || typeof row !== 'object') throw new Error('Malformed posting');
  if (provider === 'Amazon') row = early.amazon(row);
  if (provider === 'Unstop') row = early.unstop(row, now);
  if (!row) return null;
  if (provider === 'Ashby' && row.isListed === false) return null;
  if (provider === 'Ashby' && row.isListed !== true) throw new Error('Missing listing visibility');
  const id = String(row.id ?? '');
  const title = plain(row.title || row.text);
  const location = plain(row.categories?.location || row.location?.name || row.location);
  const company = provider === 'Unstop' ? plain(row.company) : board.company || plain(row.company);
  if (!/^[a-z0-9_-]{1,100}$/i.test(id) || !title || !location || !company)
    throw new Error('Missing posting identity');
  if (provider !== 'Jooble' && !inIndia(row, location)) return null;
  const deadline = validDate(row.application_deadline);
  if (deadline && deadline <= now) return null;
  const applyUrl = applicationUrl(board, id, row.absolute_url || row.applyUrl || row.link);
  if (!applyUrl) throw new Error('Invalid application URL');
  const publishedAt = validDate(row.first_published || row.publishedAt || row.createdAt);
  const metadata = row.metadata?.find?.((item) => ['Time Type', 'Job Type'].includes(item.name));
  const type = jobType(
    row.employmentType || row.categories?.commitment || metadata?.value || row.type,
    title,
  );
  const text = [
    plain(row.content || row.descriptionPlain || row.snippet),
    ...(Array.isArray(row.lists) ? row.lists.map((list) => plain(list.content)) : []),
  ]
    .filter(Boolean)
    .join('\n');
  const topics = terms
    .filter(([, matcher]) => matcher.test(title + ' ' + text))
    .map(([skill]) => skill);
  const key = [provider, slug, id].join(':');
  const remote = row.workplaceType;
  const drives = require('./drives')(title, type, text);
  const criteria = require('./fit').extract(title + '\n' + text);
  const level = eligibility(
    title,
    type,
    text,
    provider === 'Unstop' ? row.fresherEvidence : undefined,
  );
  if (board.earlyOnly && !level && !drives.length && !criteria.some((c) => c.key === 'year'))
    return null;
  return {
    title,
    location,
    type,
    drives,
    criteria,
    eligibility: level,
    salary: plain(row.salary),
    skillsRequired: [],
    description: excerpt(text) || 'See the employer’s posting for details.',
    external: {
      key,
      provider,
      board: slug,
      postingId: id,
      company,
      applyUrl,
      publishedAt,
      deadline,
      checkedAt: now,
      topics,
      workplace:
        { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' }[String(remote).toLowerCase()] ||
        '',
    },
  };
}

function parseFeed(board, body, now = new Date()) {
  const rows =
    board.provider === 'Unstop' ? body?.data?.data : board.provider === 'Lever' ? body : body?.jobs;
  if (!Array.isArray(rows) || rows.length > 5000) throw new Error('Invalid job feed');
  if (
    board.provider === 'Greenhouse' &&
    body.meta?.total !== undefined &&
    body.meta.total !== rows.length
  )
    throw new Error('Incomplete Greenhouse feed');
  const jobs = new Map();
  let rejected = board.provider === 'Unstop' ? body.missing || 0 : 0;
  for (const row of rows) {
    try {
      const job = normalize(board, row, now);
      if (job) jobs.set(job.external.key, job);
    } catch {
      rejected++;
    }
  }
  if (rejected && !jobs.size) throw new Error('No valid postings in response');
  return {
    jobs: [...jobs.values()],
    rejected,
    complete: !rejected && !['Jooble', 'Unstop', 'Amazon'].includes(board.provider),
  };
}

async function loadBoard(board, { env = process.env, request = fetch, timeout = 15000 } = {}) {
  const signal = AbortSignal.timeout(timeout);
  const read = (url, options) => readFeed(url, options, request, signal);
  const data =
    board.provider === 'Unstop'
      ? await early.unstopSearch(read)
      : await read(...requestFor(board, env));
  return parseFeed(board, data);
}

async function readFeed(url, options, request, signal) {
  // Never log upstream exceptions. The Jooble key is part of its URL.
  let response;
  try {
    response = await request(url, {
      ...options,
      redirect: 'error',
      signal,
    });
  } catch {
    throw new Error('Feed connection failed');
  }
  if (!response.ok) throw new Error('Feed HTTP ' + response.status);
  let data;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > 12 * 1024 * 1024) throw new Error();
      chunks.push(chunk);
    }
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Invalid or oversized feed');
  }
  return data;
}

module.exports = { sources, loadBoard, parseFeed, applicationUrl };
