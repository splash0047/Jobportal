const { test } = require('node:test');
const assert = require('node:assert/strict');
const { extract, evaluate } = require('../careers/fit');
const { parseFeed, sources } = require('../careers/feeds');
test('criteria retain complete source evidence beyond the excerpt and distinguish skill overlap', () => {
  const text =
    'Graduation year: 2026 or 2027\nEligible degrees: B.Tech / MCA\nBranches: CSE, ECE\nMinimum 7.5 CGPA\nAt least 65% aggregate\nNo active backlogs\n2+ years of relevant experience\nReact and Python';
  const board = sources({})[0];
  const [job] = parseFeed(board, {
    jobs: [
      {
        id: 42,
        title: 'Engineer',
        location: { name: 'Pune, India' },
        absolute_url: 'https://job-boards.greenhouse.io/' + board.slug + '/jobs/42',
        content: 'Role details. '.repeat(85) + '\n' + text,
      },
    ],
  }).jobs;
  assert(!job.description.includes('Graduation year'));
  const result = evaluate(
    job,
    {
      year: 2027,
      degree: 'BTech',
      branch: 'CSE',
      cgpa: 7.5,
      percent: 72,
      backlogs: 0,
      years: 1,
      location: 'Pune',
    },
    ['react'],
  );
  assert.equal(result.confirmed, 6);
  assert.equal(result.conflicts, 1);
  assert.equal(result.coverage, 50);
  assert.equal(result.place, true);
  assert.deepEqual(result.missing, ['Python']);
  assert(result.checks.every((c) => text.includes(c.evidence)));
  assert.equal(evaluate(job).gaps, 7);
});
test('uncertain thresholds stay unknown and empty skills have no score', () => {
  for (const text of [
    'Minimum 3.0 CGPA / 4',
    '2 years experience preferred',
    '3 years experience or equivalent',
    'Up to 5 years of experience',
    'Graduation year: 2024-2026',
    'Class of 2025\nClass of 2027',
    'Internship',
  ]) {
    assert.deepEqual(extract(text), [], text);
  }
  assert.equal(evaluate({ description: 'Internship' }).coverage, null);
});
test('local PDF review ranks actual evidence, treats C++ literally and catches missing text', async () => {
  const { review } = await import('../../frontend/job-portal/src/services/review.mjs');
  const job = {
    title: 'Backend developer',
    description: 'Build a reliable Python pipeline with PostgreSQL',
    skillsRequired: ['Python', 'C++', 'PostgreSQL'],
  };
  const report = review(
    'Projects\nManaged the student cultural committee.\nBuilt a Python pipeline with PostgreSQL for 100 users and used C++.',
    job,
  );
  assert.equal(report.score, 100);
  assert.match(report.line, /pipeline/);
  assert(review('', job).notes.length >= 3);
  assert.equal(review('C and Java', job).score, 0);
});
test('drive tags use specific hiring wording only', () => {
  const drives = require('../careers/drives');
  assert.equal(drives('Junior analyst', 'Full-time', 'No walk-in interview').length, 0);
  assert.deepEqual(
    drives('Graduate engineer trainee', 'Full-time', 'Off-campus hiring drive').map((d) => d.tag),
    ['drive', 'graduate'],
  );
});
test('recruitment duties are distinct from invitations to applicants', () => {
  const drives = require('../careers/drives');
  const tags = (title, text, type = 'Full-time') => drives(title, type, text).map((d) => d.tag);
  assert.deepEqual(
    tags(
      'Talent Acquisition Intern',
      'Support hiring drives. Assist with walk-in drives and other campaigns.',
      'Internship',
    ),
    ['internship'],
  );
  assert.deepEqual(
    tags('Talent Acquisition Specialist', 'Experience with large recruitment drives.'),
    [],
  );
  assert.deepEqual(
    tags('Operations analyst', 'You will coordinate job fairs and hiring drives.'),
    [],
  );
  assert.deepEqual(tags('Coordinator', 'Hiring driver required'), []);
  assert.deepEqual(
    tags('HR Associate', 'Assist with hiring drives. Register for our hiring drive.'),
    ['drive'],
  );
  assert.deepEqual(tags('Walk-in interview for recruiters', 'Support scheduling.'), ['walkin']);
  assert.deepEqual(tags('Analyst', 'No walk-in interviews. Apply for the off-campus drive.'), [
    'drive',
  ]);
});
