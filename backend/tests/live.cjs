// Opt-in. Reads public job postings and opens forms without submitting any data.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { sources } = require('../careers/feeds');
const origin = new URL(process.env.LIVE_SITE || 'http://localhost:5000').origin;
const preview = process.env.PUBLIC_BOARD === 'true';
const read = async (path) => {
  const r = await fetch(origin + path);
  assert.equal(r.status, 200, path);
  return r.json();
};
async function run() {
  let jobs = [];
  if (preview) {
    const result = await read('/.netlify/functions/careers');
    assert.deepEqual(result.unavailable, []);
    jobs = result.jobs;
  } else {
    const health = await read('/health/feeds');
    assert(health.boards.every((b) => b.status === 'ok'));
    let after = '';
    do {
      const result = await read('/api/jobs?limit=50' + (after ? '&after=' + after : ''));
      jobs.push(...result.items.filter((j) => j.external));
      after = result.next;
    } while (after);
  }
  const boards = sources().filter((b) => b.provider !== 'Jooble');
  assert(jobs.length);
  assert.equal(new Set(jobs.map((j) => j.external.key)).size, jobs.length);
  console.log(
    jobs.length,
    'unique jobs,',
    jobs.filter((j) => /pune/i.test(j.location)).length,
    'in Pune',
  );
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
    proxy: process.env.BROWSER_PROXY
      ? { server: process.env.BROWSER_PROXY, bypass: 'localhost,127.0.0.1' }
      : undefined,
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => console.error(err.message));
    page.setDefaultTimeout(35000);
    await page.goto(origin + '/find-jobs', { waitUntil: 'domcontentloaded' });
    await page.locator('article.job a.direct').first().waitFor();
    const first = await page.locator('article.job h3 a').first().getAttribute('href');
    if (jobs.length > 12) {
      await page.getByRole('button', { name: 'Next' }).click();
      await page
        .locator('article.job h3 a:not([href="' + first + '"])')
        .first()
        .waitFor();
      assert(!(await page.locator('article.job h3 a[href="' + first + '"]').count()));
    }
    await page.goto(origin + '/find-jobs?location=Pune', { waitUntil: 'domcontentloaded' });
    if (jobs.some((j) => /pune/i.test(j.location))) {
      await page.locator('article.job').first().waitFor();
      for (const meta of await page.locator('article.job .meta').allTextContents())
        assert.match(meta, /Pune/i);
    }
    for (const board of boards) {
      const roles = jobs.filter((j) => j.external.board === board.slug);
      assert(roles.length, board.company + ' returned no active roles');
      await page.goto(
        origin + '/find-jobs?source=' + board.provider + '&q=' + encodeURIComponent(board.company),
        { waitUntil: 'domcontentloaded' },
      );
      const card = page
        .locator('article.job')
        .filter({
          has: page.getByRole('link', {
            name: 'Apply at ' + board.company + ' for ',
            exact: false,
          }),
        })
        .first();
      const link = card.locator('a.direct');
      await link.waitFor();
      const href = await link.getAttribute('href');
      const role = roles.find((j) => j.external.applyUrl === href);
      assert(role, href);
      assert.equal(await card.locator('h3').innerText(), role.title);
      await page.setViewportSize({ width: 390, height: 840 });
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'Mobile board overflow',
      );
      await card.locator('h3 a').click();
      const apply = page.locator('aside a[target="_blank"][href="' + href + '"]');
      await apply.waitFor();
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'Mobile overflow',
      );
      const [form] = await Promise.all([context.waitForEvent('page'), apply.click()]);
      await form.waitForURL((url) => url.protocol === 'https:', { waitUntil: 'commit' });
      assert.equal(new URL(form.url()).origin, new URL(href).origin);
      assert(form.url().includes(role.external.postingId));
      await form
        .locator('form input, input[type="email"], input[type="file"]')
        .first()
        .waitFor({ state: 'attached', timeout: 35000 });
      console.log(
        board.company,
        roles.length,
        'verified application form:',
        await form.title(),
        form.url(),
      );
      await form.close();
      await page.setViewportSize({ width: 1360, height: 900 });
    }
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
