const { chromium } = require('playwright-core');

if (!process.env.TEST_MONGO_URI) throw Error('Set TEST_MONGO_URI to a disposable MongoDB instance');
process.env.NODE_ENV = 'test';
for (const name of ['AI_SERVICE_TOKEN', 'CLAMSCAN_COMMAND', 'SMTP_HOST']) process.env[name] = '';
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
process.env.JWT_SECRET = randomUUID();
process.env.DOTENV_CONFIG_QUIET = 'true';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
const { server, io } = require('../server');
const Job = require('../models/Job'),
  User = require('../models/User'),
  Application = require('../models/Application');
const assert = require('node:assert/strict');
const express = require('express');
const root = require('path').resolve('../frontend/job-portal/dist');
const site = express();
site.use(express.static(root));
site.get('*', (_, res) => res.sendFile(root + '/index.html'));
let web, browser, active;
const password = randomUUID();
const url = 'http://localhost:5173';
const snap = async (p, name) => {
  await p.evaluate(() => document.fonts.ready);

  const sizes = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  console.log(name, sizes);
  assert.equal(...sizes);
};
const click = (p, name) => p.getByRole('button', { name, exact: true }).click();
const link = (p, name) => p.getByRole('link', { name, exact: true }).first().click();
const field = (p, name, value) => p.locator('form [name="' + name + '"]').fill(value);
const wait = (p, text) => p.getByText(text, { exact: true }).first().waitFor();
const page = async (width, height) => {
  let p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => console.error(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 250));
  });
  p.on('response', (r) => {
    if (r.status() >= 400) console.error('http', r.url(), r.status());
  });
  return p;
};
async function run() {
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: 'browser_' + randomUUID() });
  await Promise.all([User.init(), Job.init(), Application.init()]);
  require('cloudinary').v2.uploader.upload = async () => ({
    public_id: 'test/resume',
    resource_type: 'image',
  });
  server.listen(5000);
  web = site.listen(5173);
  // These fixtures only exist in the isolated test database.
  const companies = [
    'Orbit Labs',
    'Meridian',
    'Northwind',
    'Paperplane',
    'Pine Studio',
    'Westline',
  ];
  const titles = [
    'Frontend Engineer',
    'Product Designer',
    'Backend Developer',
    'Data Analyst Intern',
    'Cloud Engineer',
    'Full Stack Engineer',
  ];
  for (let i = 0; i < 6; i++) {
    const name = companies[i];
    const owner = await User.create({
      name: 'Recruiter ' + i,
      email: 'owner' + i + '@example.org',
      password,
      role: 'recruiter',
      companyProfile: { name },
    });
    for (let j = 0; j < 3; j++)
      await Job.create({
        recruiterId: owner._id,
        title: titles[i] + (j ? ' ' + j : ''),
        location: ['Pune, India', 'Remote', 'Bengaluru, India'][i % 3],
        description: 'Work on the core product with our engineering team.',
        skillsRequired: [
          ['React', 'TypeScript', 'CSS'],
          ['Figma', 'Prototyping', 'Design systems'],
          ['Node.js', 'PostgreSQL', 'Docker'],
        ][i % 3],
        salary: ['₹10–16 LPA', '₹12–18 LPA', '₹8–12 LPA'][i % 3],
        type: i === 3 ? 'Internship' : 'Full-time',
        createdAt: new Date(Date.now() - (i + 1 + j * 7) * 7200000),
      });
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
  });
  const c = (active = await page(1440, 960));
  // Reproduce a hosting rewrite to index.html, then an outdated API shape.
  const listings = '**/api/jobs?limit=12';
  for (const [contentType, body] of [
    ['text/html', '<html></html>'],
    ['application/json', '[]'],
  ]) {
    await c.route(
      listings,
      (route) =>
        route.fulfill({
          status: 200,
          contentType,
          body,
          headers: {
            'Access-Control-Allow-Origin': url,
          },
        }),
      { times: 1 },
    );
    await c.goto(url);
    await c.getByRole('alert').waitFor();
  }
  await click(c, 'Retry');
  await wait(c, 'Frontend Engineer');
  await snap(c, 'board');
  for (const width of [390, 320, 768, 1024, 1150]) {
    await c.setViewportSize({ width, height: 850 });
    await snap(c, 'board' + width);
  }
  await c.setViewportSize({ width: 1280, height: 850 });
  await click(c, 'Next');
  await wait(c, 'Frontend Engineer 2');
  await click(c, 'Previous');
  await wait(c, 'Frontend Engineer');
  await field(c, 'q', 'Orbit');
  await click(c, 'Search jobs');
  await wait(c, '3');
  await link(c, 'Frontend Engineer');
  await link(c, 'Sign in to apply');
  await link(c, 'Create an account');
  await field(c, 'name', 'Test Developer');
  await field(c, 'email', 'testuser@example.org');
  await field(c, 'password', password);
  await click(c, 'Create account');
  await link(c, 'Upload résumé');
  await c.setViewportSize({ width: 390, height: 844 });
  await field(c, 'bio', 'Web developer');
  await c.getByText('Academics and job preferences').click();
  await c.getByLabel('Graduation year').fill('2027');
  await c.getByLabel('CGPA out of 10').fill('8.1');
  await c.getByLabel('Active backlogs').fill('0');
  await c.getByText('Academics and job preferences').click();
  await c.getByPlaceholder('C++, React, SQL').fill('react, CSS');
  await click(c, 'Save profile');
  await wait(c, 'Profile saved');
  const pdf = await require('pdf-lib').PDFDocument.create();
  pdf
    .addPage()
    .drawText('Projects: Developed a React and TypeScript application with CSS for 100 users.');
  const pdfBytes = Buffer.from(await pdf.save());
  await c.locator('input[type=file]').setInputFiles({
    name: 'test.pdf',
    mimeType: 'application/pdf',
    buffer: pdfBytes,
  });
  await click(c, 'Upload résumé');
  await wait(c, 'View current PDF');
  const cookies = await c.context().cookies();
  assert.ok(cookies.some((cookie) => cookie.name === 'workflow_session' && cookie.httpOnly));
  assert.equal(await c.evaluate(() => localStorage.getItem('token')), null);
  await snap(c, 'profile');
  await link(c, 'Return to job');
  await wait(c, 'Your eligibility');
  await c.getByText('Compare a résumé with this role').click();
  await c
    .locator('input[type=file]')
    .setInputFiles({ name: 'local.pdf', mimeType: 'application/pdf', buffer: pdfBytes });
  await c.getByText(/% of listed skills found/).waitFor();
  await c.getByText('Interview practice', { exact: true }).click();
  const savedStep = c.waitForResponse(
    (r) => r.url().includes('/api/career/practice/') && r.request().method() === 'PUT',
  );
  await c.getByLabel('Research the company').click();
  assert.equal((await savedStep).status(), 200);
  await wait(c, '1 of 5 steps complete');
  await click(c, 'Next question');
  await snap(c, 'practice');
  await click(c, 'Save job · Frontend Engineer');
  await click(c, 'Submit application');
  await link(c, 'Track application');
  await wait(c, 'Applied');
  await snap(c, 'applied');
  await c.goto(url + '/insights');
  await wait(c, 'Learning plan');
  for (const width of [320, 390, 768, 1280]) {
    await c.setViewportSize({ width, height: 850 });
    await snap(c, 'progress');
  }
  await c.setViewportSize({ width: 390, height: 844 });
  await c.goto(url + '/my-applications');
  await wait(c, 'Applied');
  const r = (active = await page(1280, 860));
  await r.goto(url + '/login');
  await field(r, 'email', 'owner0@example.org');
  await field(r, 'password', password);
  await click(r, 'Sign in');
  await wait(r, 'Waiting for review');
  await snap(r, 'dashboard');
  await r.getByText('1 to review').click();
  await wait(r, 'Test Developer');
  await snap(r, 'review');
  await r.getByLabel('Application status').selectOption('');
  await click(r, 'Shortlist');
  await r.locator('.Shortlisted').waitFor();
  await wait(r, 'Test Developer');
  await click(r, 'Message');
  await r.getByPlaceholder('Write a message').fill('Interview on Friday?');
  await click(r, 'Send');
  active = c;
  await c.reload();
  await wait(c, 'Shortlisted');
  await click(c, 'Message recruiter');
  await c.getByText('Interview on Friday?').waitFor();
  await c.getByPlaceholder('Write a message').fill('Yes, thanks');
  await click(c, 'Send');
  active = r;
  await r.getByText('Yes, thanks').waitFor();
  await click(r, 'Close chat');
  await link(r, 'Listings');
  await r.locator('article').filter({ hasText: '1 applications' }).getByText('Close job').click();
  await click(r, 'Confirm close');
  await wait(r, 'Reopen job');
  await link(r, 'Post a job');
  await field(r, 'title', 'Network Engineer');
  await field(r, 'location', 'Pune');
  await field(r, 'skills', 'Python,SQL');
  await field(r, 'description', 'Build the network product.');
  await click(r, 'Preview listing');
  await click(r, 'Edit details');
  await click(r, 'Preview listing');
  await click(r, 'Publish job');
  await wait(r, 'Network Engineer');
  active = c;
  await c.goto(url + '/saved-jobs');
  await wait(c, 'Closed');
  await click(c, 'Remove from saved jobs · Frontend Engineer');
  await wait(c, 'Nothing saved yet');
  await click(c, 'Light theme');
  await c.reload();
  await click(c, 'Dark theme');
  await c.goto(url);
  await wait(c, 'Network Engineer');
  await snap(c, 'dark');
  await c.setViewportSize({ width: 1280, height: 880 });
  for (const [name, key, value] of [
    ['2027 batch', 'batch', '2027'],
    ['Off-campus', 'drive', 'offcampus'],
    ['Hiring drives', 'drive', 'drive'],
  ]) {
    await click(c, name);
    await wait(c, 'No matching roles');
    assert.equal(new URL(c.url()).searchParams.get(key), value);
    await click(c, name);
    await wait(c, 'Network Engineer');
  }
  await click(c, 'Freshers / 0 years');
  await wait(c, 'No matching roles');
  await click(c, 'Follow search');
  await wait(c, 'Following search');
  // This fixture exists only in the isolated browser test database.
  const { saveSnapshot } = require('../careers/sync');
  const { parseFeed, sources } = require('../careers/feeds');
  const board = sources({})[1];
  await saveSnapshot(
    board,
    parseFeed(board, {
      jobs: [
        {
          id: 12345,
          title: 'Graduate Engineer Trainee',
          location: { name: 'Pune, India' },
          absolute_url: 'https://job-boards.eu.greenhouse.io/nice/jobs/12345',
          content: 'Freshers can apply.',
        },
      ],
    }),
  );
  await c.goto(url + '/alerts');
  await wait(c, '1 new');
  await snap(c, 'alerts');
  await click(c, 'Mark all read');
  await wait(c, '0 new');
  await link(c, 'View search');
  await wait(c, 'Graduate Engineer Trainee');
  await link(c, 'Graduate Engineer Trainee');
  assert.equal(
    await c.locator('a[target="_blank"]').getAttribute('href'),
    'https://job-boards.eu.greenhouse.io/nice/jobs/12345',
  );
  await click(c, 'I applied');
  await link(c, 'In tracker');
  await c.getByLabel('Status for Graduate Engineer Trainee').selectOption('Interview');
  await wait(c, 'Status updated');
  await c.reload();
  const stage = c.getByLabel('Status for Graduate Engineer Trainee');
  await stage.waitFor();
  assert.equal(await stage.inputValue(), 'Interview');
  await c.setViewportSize({ width: 320, height: 780 });
  await snap(c, 'external tracker');
  await click(c, 'Remove from tracker');
  await wait(c, 'No external applications yet');
  await c.goto(url + '/alerts');
  await click(c, 'Remove alert');
  await wait(c, 'Follow your first search');
  await click(c, 'Sign out');
  await wait(c, 'Sign in');
  assert.ok(!(await c.context().cookies()).some((cookie) => cookie.name === 'workflow_session'));
  console.log('PASS');
}
run()
  .catch(async (err) => {
    console.error(err);
    if (active) {
      console.log(active.url(), (await active.locator('body').innerText()).slice(0, 600));
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    web?.close();
    io.close();
    if (mongoose.connection.name?.startsWith('browser_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
