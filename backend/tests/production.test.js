const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const { deflateSync } = require('node:zlib');
const { PDFDocument } = require('pdf-lib');

test(
  'production adapter, private page PDFs, opt-in, personalized digest and HTTP chat',
  { skip: !process.env.TEST_MONGO_URI && 'Requires disposable MongoDB' },
  async (t) => {
    const dbName = 'workflow_p4_' + randomUUID().replaceAll('-', '');
    const uri = new URL(process.env.TEST_MONGO_URI);
    uri.pathname = '/' + dbName;
    Object.assign(process.env, {
      WORKFLOW_ATLAS_URI: uri.href,
      WORKFLOW_ORIGIN: 'https://portal.example.org',
      WORKFLOW_SESSION_SECRET: randomUUID(),
      SMTP_EMAIL: 'test@example.org',
      SMTP_HOST: 'localhost',
      SMTP_PASSWORD: randomUUID(),
      SMTP_PORT: '587',
      CAREER_SYNC: 'off',
      WELCOME_EMAIL: 'off',
    });
    const { handler } = require('../netlify');
    const messages = [];
    t.mock.method(require('nodemailer'), 'createTransport', () => ({
      sendMail: async (message) => {
        messages.push(message);
        return { accepted: [message.to] };
      },
    }));
    t.after(async () => {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    async function api(path, method = 'GET', cookie = '', data, expected = 200) {
      const target = new URL(path, process.env.WORKFLOW_ORIGIN);
      const result = await handler(
        {
          path: '/.netlify/functions/workflow' + target.pathname,
          httpMethod: method,
          headers: {
            'content-type': 'application/json',
            'x-session-mode': 'cookie',
            'x-nf-client-connection-ip': '127.0.0.1',
            origin: process.env.WORKFLOW_ORIGIN,
            cookie,
          },
          queryStringParameters: Object.fromEntries(target.searchParams),
          body: JSON.stringify(data),
        },
        {},
      );
      assert.equal(result.statusCode, expected, path + ' ' + result.body?.slice(0, 100));
      const body = result.body ? JSON.parse(result.body) : {};
      const cookies = result.multiValueHeaders?.['set-cookie'] || result.headers?.['set-cookie'];
      if (cookies && [200, 201].includes(expected)) {
        assert.match(String(cookies), /HttpOnly; Secure; SameSite=Lax/);
        body.cookie = String(cookies).split(';')[0];
      }
      return body;
    }
    assert.equal((await api('/ready')).ready, true);
    const User = require('../models/User'),
      Job = require('../models/Job');
    const { runDigests } = require('../mail/digest');
    const register = (name, role) =>
      api(
        '/auth/register',
        'POST',
        '',
        { name, role, email: name + '@example.org', password: randomUUID() },
        201,
      );
    const candidate = await register('student', 'candidate');
    const owner = await register('manager', 'recruiter');
    const stranger = await register('other', 'recruiter');
    const c = candidate.cookie,
      r = owner.cookie;
    assert.equal(candidate.token, undefined);
    assert.equal((await api('/auth/me', 'GET', c)).resumeMode, 'pages');
    await api('/email/request', 'POST', r, {}, 403);
    await api('/career/alerts?location=Pune&q=React', 'POST', c, {}, 201);
    await api('/career/alerts?skill=React', 'POST', c, {}, 201);
    await api('/email/request', 'POST', c, { email: 'other@example.org' });
    assert.equal(messages[0].to.address, candidate.email);
    const code = messages[0].text.match(/\d{6}/)[0];
    await api('/email/confirm', 'POST', c, { code: code === '111111' ? '222222' : '111111' }, 400);
    await api('/email/confirm', 'POST', c, { code });
    await api('/email/confirm', 'POST', c, { code }, 400);
    assert.equal((await api('/email', 'GET', c)).enabled, true);
    process.env.WORKFLOW_WEB_PUSH = JSON.stringify(require('web-push').generateVAPIDKeys());
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test',
      keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
    };
    await api(
      '/career/push',
      'PUT',
      c,
      { subscription: { ...subscription, endpoint: 'http://localhost/test' } },
      400,
    );
    await api('/career/push', 'PUT', c, { subscription });
    const post = (title, skillsRequired) =>
      api(
        '/jobs',
        'POST',
        r,
        {
          title,
          location: 'Pune',
          description: 'Testing hiring workflows.',
          type: 'Full-time',
          skillsRequired,
        },
        201,
      );
    const job = await post('React <Lead>', ['React']);
    await post('Sales analyst', ['Sales']);
    const pixels = deflateSync(Buffer.alloc(128 * 128 * 3, 255)).toString('base64');
    await api('/resume/upload', 'POST', c, { pages: [{ width: 64, height: 64, pixels }] }, 400);
    await api('/resume/upload', 'POST', c, {
      pages: [{ width: 128, height: 128, pixels }],
      skills: ['React'],
    });
    const original = await api('/resume/mine', 'GET', c);
    assert.equal((await PDFDocument.load(Buffer.from(original.pdf, 'base64'))).getPageCount(), 1);
    const app = await api('/applications', 'POST', c, { jobId: job._id }, 201);
    assert.equal(app.matchScore, 100);
    await api('/resume/upload', 'POST', c, {
      pages: [
        {
          width: 128,
          height: 128,
          pixels: deflateSync(Buffer.alloc(128 * 128 * 3)).toString('base64'),
        },
      ],
    });
    assert.equal((await api('/resume/applications/' + app._id, 'GET', r)).pdf, original.pdf);
    await api('/resume/applications/' + app._id, 'GET', stranger.cookie, undefined, 404);
    const versions = await api('/resume/versions', 'GET', c);
    assert.equal(versions.length, 2);
    const used = versions.find((v) => v.applications === 1);
    assert(!used.current);
    await api('/resume/versions/' + used._id, 'GET', r, undefined, 403);
    await api('/resume/versions/' + used._id, 'PUT', c, {});
    assert.equal((await api('/resume/mine', 'GET', c)).pdf, original.pdf);
    await api('/auth/me', 'PATCH', c, { preferences: { cgpa: 11 } }, 400);
    const profile = await api('/auth/me', 'PATCH', c, {
      preferences: { cgpa: 7.5, year: 2027, backlogs: 0, location: 'Pune' },
    });
    assert.equal(profile.preferences.year, 2027);
    const fit = await api('/career/fit/' + job._id, 'GET', c);
    assert(fit.place);
    assert.equal(fit.coverage, 100);

    await api('/chat/' + candidate._id, 'POST', stranger.cookie, { message: 'hello' }, 403);
    await api('/chat/' + candidate._id, 'POST', r, { message: 'Interview tomorrow?' }, 201);
    assert.equal((await api('/chat/' + owner._id, 'GET', c))[0].message, 'Interview tomorrow?');
    const [alert] = await api('/career/alerts', 'GET', c);
    await api('/career/alerts/' + alert._id, 'PATCH', c, { through: alert.through });
    await api('/career/practice/' + job._id, 'PUT', c, { completed: ['research', 'technical'] });
    assert.equal((await api('/career/practice/' + job._id, 'GET', c)).completed.length, 2);
    await api('/career/practice/' + job._id, 'GET', r, undefined, 403);
    assert.equal((await api('/jobs?full=1&q=workflows&limit=12')).total, 2);
    assert.equal((await api('/jobs?time=hour&limit=12')).total, 2);
    assert.equal((await api('/jobs?drive=all&limit=12')).total, 0);
    await api('/jobs?drive=invalid', 'GET', '', undefined, 400);
    const dashboard = await api('/career/dashboard', 'GET', c);
    assert.equal(dashboard.activity.applications, 1);
    assert.equal(dashboard.size, 2);
    assert.equal(dashboard.gaps[0].skill, 'Sales');
    assert.equal(dashboard.gaps[0].oneAway, 1);
    await api('/career/dashboard', 'GET', r, undefined, 403);
    const { runPush } = require('../mail/push');
    const sent = [];
    const send = async (sub, body) => sent.push(JSON.parse(body));
    const due = new Date(Date.now() + 86400001);
    await Promise.all([runPush({ send, now: due }), runPush({ send, now: due })]);
    assert.deepEqual(sent, [{ count: 1, more: false }]);
    await api('/career/push', 'DELETE', c, undefined, 204);
    assert.equal((await api('/career/push', 'GET', c)).enabled, false);
    const fail = await runDigests({
      now: due,
      send: async () => {
        throw Error('offline');
      },
    });
    assert.equal(fail.failed, 1);
    const retry = new Date(+due + 3600001);
    await Promise.all([runDigests({ now: retry }), runDigests({ now: retry })]);
    assert.equal(messages.length, 2);
    assert.equal(messages[1].to.address, candidate.email);
    assert.equal(messages[1].html.match(/React &lt;Lead&gt;/g)?.length, 1);
    assert(!messages[1].text.includes('Sales analyst'));
    assert(messages[1].text.includes('/jobs/' + job._id));
    assert.equal((await runDigests({ now: new Date(+retry + 86400001) })).empty, 1);
    const stop = messages[1].text.split('#').at(-1);
    await api('/email/unsubscribe', 'POST', '', { token: stop });
    assert.equal((await api('/email', 'GET', c)).enabled, false);
    assert.equal((await User.findById(candidate._id)).alerts.length, 2);
    assert.equal(await Job.countDocuments(), 2);
    const exported = await api('/account/export', 'GET', c);
    assert.equal(exported.email, candidate.email);
    assert(!/password|codeHash|sessionVersion|publicId|stop":/.test(JSON.stringify(exported)));
    process.env.WORKFLOW_MODERATOR_SHA256 = require('node:crypto')
      .createHash('sha256')
      .update(owner.email)
      .digest('hex');
    await api('/community/ops', 'GET', r, undefined, 403);
    await api('/community/reports/' + job._id, 'POST', c, { reason: 'Expired opening' }, 201);
    await api('/account/verify', 'POST', r, {});
    const verify = messages.at(-1).text.match(/\d{8}/)[0];
    await api('/account/confirm', 'POST', r, { code: verify });
    await api('/account/confirm', 'POST', r, { code: verify }, 400);
    assert((await api('/auth/me', 'GET', r)).verified);
    await api('/community/ops', 'GET', c, undefined, 403);
    const ops = await api('/community/ops', 'GET', r);
    assert.equal(ops.reports.length, 1);
    assert(!ops.reports[0].owner);
    await api('/community/reports/' + ops.reports[0]._id, 'PATCH', r, { action: 'hide' });
    await api('/jobs/' + job._id, 'GET', '', undefined, 404);
    assert.equal((await api('/jobs?limit=12')).total, 1);
    await api('/community/restore/' + job._id, 'PATCH', r, {}, 204);
    await api('/jobs/' + job._id);
    const fresh = randomUUID(),
      email = candidate.email;
    const known = await api('/account/forgot', 'POST', '', { email }, 202);
    assert.deepEqual(
      known,
      await api('/account/forgot', 'POST', '', { email: 'unknown@example.org' }, 202),
    );
    await api('/career/push', 'PUT', c, { subscription });
    const reset = messages.at(-1).text.match(/\d{8}/)[0];
    await api('/account/reset', 'POST', '', { email, code: reset, password: fresh }, 204);
    await api('/account/reset', 'POST', '', { email, code: reset, password: fresh }, 400);
    await api('/auth/me', 'GET', c, undefined, 401);
    const login = await api('/auth/login', 'POST', '', { email, password: fresh });
    assert.equal((await api('/career/push', 'GET', login.cookie)).enabled, false);
    await api('/account', 'DELETE', login.cookie, { password: fresh, confirmation: 'NO' }, 400);
    await api('/account', 'DELETE', login.cookie, { password: fresh, confirmation: 'DELETE' }, 204);
    assert.equal(await User.findById(candidate._id), null);
    assert.equal(await require('../models/Resume').countDocuments(), 0);
    assert.equal(await require('../models/Application').countDocuments(), 0);
    assert.equal(await require('../models/Message').countDocuments(), 0);
    assert.equal(await Job.countDocuments(), 2);
    await api('/auth/logout', 'POST', r, {}, 204);
    await api('/auth/me', 'GET', r, undefined, 401);
    await api('/auth/me', 'GET', c, undefined, 401);
  },
);
