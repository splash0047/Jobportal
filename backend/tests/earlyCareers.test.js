const { test } = require('node:test');
const assert = require('node:assert/strict');
const { applicationUrl, parseFeed, loadBoard, sources } = require('../careers/feeds');
const amazon = sources({ CAREER_BOARDS: 'amazon-india' })[0];
const portal = sources({ CAREER_BOARDS: 'india-students' })[0];

test('Amazon only accepts matching Indian internship pages and explicit graduation years', () => {
  const row = {
    id_icims: '123',
    country_code: 'IND',
    city: 'Mumbai',
    title: 'Data Center Intern',
    job_path: '/en/jobs/123/data-center-intern',
    basic_qualifications: 'Graduation Year: 2027<br>No active backlogs',
  };
  const result = parseFeed(amazon, {
    jobs: [
      row,
      { ...row, country_code: 'USA' },
      { ...row, title: 'Manager' },
      { ...row, id_icims: '456' },
    ],
  });
  assert.equal(result.complete, false);
  assert.equal(result.rejected, 1);
  assert.equal(result.jobs.length, 1);
  assert.equal(result.jobs[0].eligibility.level, 'intern');
  assert.deepEqual(result.jobs[0].criteria[0].values, ['2027']);
  assert.equal(applicationUrl(amazon, '123', 'https://www.amazon.jobs/en/jobs/1234/test'), null);
  assert.equal(
    applicationUrl(amazon, '123', 'https://www.amazon.jobs.example.org/en/jobs/123/test'),
    null,
  );
});
function posting() {
  return {
    id: 123,
    title: 'Software Engineer',
    status: 'LIVE',
    visibility: 'public',
    regn_open: 1,
    isPaid: false,
    public_url: 'jobs/software-engineer-123',
    seo_url: 'https://unstop.com/jobs/software-engineer-123',
    end_date: '2027-01-11T12:00:00+05:30',
    regnRequirements: {
      start_regn_dt: '2026-12-01T00:00:00Z',
      end_regn_dt: '2027-01-05T12:00:00+05:30',
    },
    organisation: { name: 'Employer' },
    locations: [{ city: 'Pune', country: 'India' }],
    jobDetail: { timing: 'full_time' },
    filters: [{ type: 'eligible', name: 'Fresher' }],
  };
}
test('Unstop requires active free registration, India location and a matching job URL', () => {
  const row = posting();
  const parse = (updates = {}, date = '2027-01-01') =>
    parseFeed(portal, { data: { data: [{ ...row, ...updates }] } }, new Date(date)).jobs;
  const [job] = parse();
  assert.equal(job.external.company, 'Employer');
  assert.equal(job.external.deadline.toISOString(), '2027-01-05T06:30:00.000Z');
  assert.equal(job.eligibility.level, 'fresher');
  assert.equal(job.type, 'Full-time');
  assert.equal(parse({}, '2027-01-05T06:30:00Z').length, 0);
  assert.equal(parse({}, '2026-11-30').length, 0);
  for (const fields of [
    { locations: [] },
    { locations: [{ country: 'USA', city: 'Pune' }] },
    { visibility: 'private' },
    { status: 'CLOSED' },
    { isPaid: true },
    { regn_open: 0 },
    { end_date: 'invalid' },
    { regnRequirements: null },
    { details: 'Minimum 4 years of experience' },
    { jobDetail: { min_experience: 2 } },
  ])
    assert.equal(parse(fields).length, 0, JSON.stringify(fields));
  assert.equal(
    parse({ title: 'Online drive - Pan India', locations: [] })[0].drives[0].tag,
    'drive',
  );
  assert.equal(
    parse({ title: 'Off-campus hiring drive', filters: [] })[0].drives[1].tag,
    'offcampus',
  );
  for (const url of [
    'https://unstop.com/jobs',
    'https://unstop.com/blog/software-123',
    'https://unstop.com/jobs/software-1234',
    'https://unstop.com.example.org/jobs/software-123',
  ])
    assert.equal(applicationUrl(portal, '123', url), null);
});
test('search pages merge by posting ID, isolate failures and never retire absent roles', async () => {
  const request = async (url) => {
    assert.match(url, /oppstatus=open/);
    if (url.endsWith('2027')) return new Response('', { status: 503 });
    const row = posting();
    row.end_date = row.regnRequirements.end_regn_dt = new Date(Date.now() + 86400000).toISOString();
    row.regnRequirements.start_regn_dt = new Date(Date.now() - 86400000).toISOString();
    return Response.json({ data: { data: [row] } });
  };
  const result = await loadBoard(portal, { request });
  assert.equal(result.complete, false);
  assert.ok(result.rejected > 0);
  assert.equal(result.jobs.length, 1);
  await assert.rejects(loadBoard(portal, { request: async () => Response.json({}) }));
});
