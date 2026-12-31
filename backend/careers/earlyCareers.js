// Public search windows are never complete company inventories.
const searches = [
  ['jobs', 'off campus', 100],
  ['jobs', 'hiring drive', 100],
  ['jobs', '2027', 100],
  ['jobs', 'fresher', 50],
  ['jobs', 'graduate trainee', 50],
  ['jobs', 'software', 50],
  ['internships', 'software', 50],
  ['internships', '2027', 50],
];

async function unstopSearch(read) {
  const results = [];
  let cursor = 0;
  // Share one deadline across all pages. A failed query must not discard
  // successful pages or be mistaken for zero active vacancies.
  async function worker() {
    while (cursor < searches.length) {
      const [kind, term, limit] = searches[cursor++];
      try {
        const page = await read(
          'https://unstop.com/api/public/opportunity/search-result?opportunity=' +
            kind +
            '&oppstatus=open&per_page=' +
            limit +
            '&page=1&searchTerm=' +
            encodeURIComponent(term),
        );
        const rows = page?.data?.data;
        if (!Array.isArray(rows) || rows.length > limit) throw new Error('Invalid search response');
        results.push(rows);
      } catch {
        // Count unavailable queries below.
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (!results.length) throw new Error('Unstop search unavailable');
  return { data: { data: results.flat() }, missing: searches.length - results.length };
}

function unstop(row, now) {
  const { regnRequirements: registration, jobDetail: job } = row;
  const start = Date.parse(registration?.start_regn_dt);
  const deadline = Math.min(Date.parse(registration?.end_regn_dt), Date.parse(row.end_date));
  if (
    !job ||
    row.status !== 'LIVE' ||
    !['public', 'both'].includes(row.visibility) ||
    row.regn_open !== 1 ||
    row.isPaid !== false ||
    !(start <= now && now < deadline)
  )
    return null;
  const cities =
    row.locations
      ?.filter((l) => l.country === 'India')
      .map((l) => l.city)
      .filter(Boolean) || [];
  const location = cities.length
    ? [...new Set(cities)].join(', ') + ', India'
    : /\bpan[- ]india\b/i.test(row.title)
      ? 'Pan India'
      : null;
  if (!location) return null;
  if (
    !/^(?:jobs|internships)\//.test(row.public_url) ||
    row.seo_url !== 'https://unstop.com/' + row.public_url
  )
    throw new Error('Mismatched posting URL');
  const internship = row.public_url.startsWith('internships/');
  const fresher =
    row.filters?.some((f) => f.type === 'eligible' && f.name === 'Fresher') &&
    (job.min_experience == null || Number(job.min_experience) === 0);
  return {
    id: row.id,
    title: row.title,
    company: row.organisation?.name,
    location,
    country: 'IN',
    application_deadline: deadline,
    publishedAt: row.approved_date,
    applyUrl: row.seo_url,
    employmentType: internship ? 'Internship' : job.timing?.replace('_', '-'),
    workplaceType: { wfh: 'remote', in_office: 'onsite', hybrid: 'hybrid' }[job.type],
    content: row.details,
    fresherEvidence: fresher ? 'Unstop eligibility: Fresher' : undefined,
  };
}

function amazon(row) {
  if (row.country_code !== 'IND' || !row.city || !/\bintern(?:ship)?\b/i.test(row.title))
    return null;
  return {
    id: row.id_icims,
    title: row.title,
    location: row.city + ', India',
    country: 'IN',
    publishedAt: row.posted_date,
    applyUrl: 'https://www.amazon.jobs' + row.job_path,
    content: [row.basic_qualifications, row.description].filter(Boolean).join('\n'),
  };
}
module.exports = { unstopSearch, unstop, amazon };
