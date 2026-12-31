// Deployed only on the primary Netlify site. Read credentials at runtime.
// Never rely on request Host/Origin to select the trusted origin.
const serverless = require('serverless-http');
const mongoose = require('mongoose');
let api, connection;

function initialize() {
  const { WORKFLOW_ATLAS_URI, WORKFLOW_SESSION_SECRET, WORKFLOW_ORIGIN } = process.env;
  if (
    !WORKFLOW_ATLAS_URI ||
    WORKFLOW_SESSION_SECRET?.length < 32 ||
    !WORKFLOW_SESSION_SECRET ||
    !WORKFLOW_ORIGIN
  )
    return;
  if (!api) {
    Object.assign(process.env, {
      JWT_SECRET: WORKFLOW_SESSION_SECRET,
      CLIENT_ORIGIN: WORKFLOW_ORIGIN,
      NODE_ENV: 'production',
      WORKFLOW_FUNCTION: 'true',
      SERVE_WEB: 'false',
      RESUME_UPLOADS: 'pages',
      TRUST_PROXY_HOPS: '0',
    });
    const { app } = require('./server');
    api = serverless(app, { binary: false });
  }
}
initialize();

async function connect() {
  if (!api) throw Error('Service not configured');
  if (!connection || mongoose.connection.readyState === 0) {
    connection = mongoose
      .connect(process.env.WORKFLOW_ATLAS_URI, {
        // Atlas Free shares the connection limit across all warm instances.
        maxPoolSize: 4,
        minPoolSize: 0,
        maxIdleTimeMS: 30000,
        serverSelectionTimeoutMS: 7000,
      })
      .then(async () => {
        await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
      })
      .catch((err) => {
        connection = null;
        throw err;
      });
  }
  return connection;
}

async function handler(event, context) {
  context.callbackWaitsForEmptyEventLoop = false;
  try {
    await connect();
    const raw = event.path.replace(/^\/\.netlify\/functions\/workflow(?=\/|$)/, '/api');
    if (!/^\/api\//.test(raw)) return { statusCode: 404, body: '{}' };
    const headers = { ...event.headers };
    delete headers['x-forwarded-for'];
    delete headers['X-Forwarded-For'];
    delete headers.forwarded;
    const requestContext = {
      identity: {
        sourceIp:
          headers['x-nf-client-connection-ip'] ||
          event.requestContext?.identity?.sourceIp ||
          '127.0.0.1',
      },
    };
    return await api(
      { ...event, headers, path: raw, requestContext, multiValueHeaders: undefined },
      context,
    );
  } catch (err) {
    console.error('API unavailable', err.name, err.code);
    return {
      statusCode: 503,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({ message: 'The service is unavailable. Please retry shortly.' }),
    };
  }
}

async function scheduled(event, context) {
  context.callbackWaitsForEmptyEventLoop = false;
  const start = Date.now();
  await connect();
  const { syncAll } = require('./careers/sync');
  const { runDigests } = require('./mail/digest');
  const { checkLinks, deduplicate } = require('./careers/quality');
  const [feeds, mail, push, checked] = await Promise.all([
    syncAll({ deadline: start + 19000 }),
    runDigests({ deadline: start + 15000, limit: 12 }),
    require('./mail/push').runPush({ deadline: start + 15000 }),
    checkLinks({ deadline: start + 15500 }).catch(() => -1),
  ]);
  if (Date.now() < start + 18500 && feeds.length) await deduplicate();
  if (mail.failed || push.failed || checked < 0)
    await require('./models/Community').Incident.create({
      kind: 'maintenance',
      route: [mail.failed ? 'email' : '', push.failed ? 'push' : '', checked < 0 ? 'links' : '']
        .filter(Boolean)
        .join(' '),
    });
  console.log(
    JSON.stringify({
      event: 'maintenance',
      checked,
      feeds: feeds.filter((f) => f.status === 'ok').length,
      mail,
      push,
    }),
  );
  return { statusCode: 200, body: '' };
}
module.exports = { handler, scheduled };
