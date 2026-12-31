const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./config/db');
const cookieParser = require('cookie-parser');
const { cookieName } = require('./utils/session');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('./models/User');
const Message = require('./models/Message');
const canChat = require('./utils/chatAccess');
const { limit } = require('./middleware/limits');

// Load env vars
dotenv.config();

const { randomUUID } = require('node:crypto');
const path = require('node:path');
const feeds = require('./careers/sync');
const app = express();
const hops = Number(process.env.TRUST_PROXY_HOPS);
if (Number.isInteger(hops) && hops >= 1 && hops <= 5) app.set('trust proxy', hops);
app.use((req, res, next) => {
  const requestId = randomUUID(),
    start = Date.now();
  res.set('X-Request-Id', requestId);
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    if (res.statusCode >= 400 || durationMs >= 1000)
      console.log(
        JSON.stringify({
          event: 'http_request',
          requestId,
          method: req.method,
          route: req.route?.path,
          status: res.statusCode,
          durationMs,
        }),
      );
  });
  next();
});
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

// Middleware
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(cookieParser());
// Cookie authentication requires a non-simple header and an approved origin.
// A same-origin GET may omit Origin. Never accept a cross-site cookie write.
app.use('/api', (req, res, next) => {
  const origin = req.get('Origin');
  if (
    req.get('X-Session-Mode') === 'cookie' &&
    (origin ? !allowedOrigins.includes(origin) : !['GET', 'HEAD'].includes(req.method))
  ) {
    return res.status(403).json({ message: 'Unrecognized browser origin' });
  }
  next();
});
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
if (process.env.RESUME_UPLOADS === 'pages')
  app.use('/api/resume/upload', express.json({ limit: '3mb' }));
app.use(express.json({ limit: '100kb' }));
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'style-src': [
          "'self'",
          "'unsafe-inline'",
          'https://fonts.googleapis.com',
          'https://fonts.gstatic.com',
          'https://cdn.jsdelivr.net',
        ],
        'script-src': ["'self'"],
        'upgrade-insecure-requests': null,
        'img-src': ["'self'", 'data:', 'https://res.cloudinary.com'], // Allow Cloudinary images
      },
    },
  }),
);

// Basic Route
const serveWeb = process.env.SERVE_WEB === 'true';
if (!serveWeb)
  app.get('/', (req, res) => {
    res.send('API is running...');
  });
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get(
  ['/health/feeds', '/api/health/feeds'],
  require('./middleware/asyncHandler')(async (_req, res) => {
    const boards = await feeds.health();
    const enabled = process.env.CAREER_SYNC !== 'off';
    const degraded =
      enabled &&
      (!boards.length || boards.some((b) => ['failed', 'stale', 'partial'].includes(b.status)));
    res
      .set('Cache-Control', 'no-store')
      .status(degraded ? 503 : 200)
      .json({ enabled, boards });
  }),
);
app.get('/ready', (req, res) =>
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
    status: mongoose.connection.readyState === 1 ? 'ready' : 'database unavailable',
  }),
);
app.use('/api/auth/login', limit('login', 20));
app.use('/api/auth/register', limit('register', 10));

// Routes
app.get('/api/ready', async (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    ready,
    release: 'career-intelligence-1',
    pushConfigured: Boolean(process.env.WORKFLOW_WEB_PUSH),
    emailConfigured: !!require('./mail/delivery').provider(),
    resume: process.env.RESUME_UPLOADS || 'cloudinary',
  });
});
app.use('/api/community', require('./routes/community').router);
app.use('/api/account', require('./routes/account'));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/email', require('./routes/emailRoutes'));
app.use('/api/career', require('./routes/careerRoutes'));
app.use('/api/jobs', require('./routes/jobRoutes'));
if (process.env.RESUME_UPLOADS === 'off') {
  app.use('/api/resume', (_req, res) =>
    res.status(503).json({ message: 'Resume storage is disabled on this deployment.' }),
  );
}
app.use('/api/resume/upload', limit('upload', 15));
app.use('/api/resume', require('./routes/resumeRoutes'));
app.use('/api/applications', require('./routes/applicationRoutes'));
app.use('/api/chat', require('./routes/chatRoutes'));
app.use('/api', (_req, res) => res.status(404).json({ message: 'Unknown endpoint' }));
if (serveWeb) {
  const dist = path.resolve(__dirname, 'public');
  app.use(express.static(dist));
  app.get('*', (req, res, next) =>
    req.accepts('html') && !path.extname(req.path)
      ? res.sendFile(path.join(dist, 'index.html'))
      : next(),
  );
}
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed')
    return res.status(400).json({ message: 'Invalid JSON' });
  if (error.type === 'entity.too.large')
    return res.status(413).json({ message: 'Request too large' });
  if (error.code === 11000) return res.status(409).json({ message: 'Record already exists' });
  if (mongoose.connection.readyState === 1)
    require('./models/Community')
      .Incident.create({
        kind: 'request',
        route: req.method + ' ' + (req.route?.path || 'api'),
        requestId: res.get('X-Request-Id'),
      })
      .catch(() => {});
  console.error('Request failed:', req.method, req.route?.path, error.name, error.code);
  res.status(500).json({ message: 'Internal server error' });
});

// Create Server
const server = require('http').createServer(app);
const io = require('socket.io')(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST'],
  },
});
app.set('io', io);
io.engine.use(cookieParser());
io.use(async (socket, next) => {
  try {
    const origin = socket.handshake.headers.origin;
    const sameOrigin = !origin && socket.handshake.headers['sec-fetch-site'] === 'same-origin';
    const token =
      socket.handshake.auth?.token ||
      ((sameOrigin || allowedOrigins.includes(origin)) && socket.request.cookies?.[cookieName]);
    if (!token) return next(new Error('Authentication required'));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('_id role sessionVersion');
    if (!user || (user.sessionVersion || 0) !== (decoded.sv || 0))
      return next(new Error('Authentication required'));
    socket.user = user;
    socket.expiresAt = decoded.exp * 1000;
    next();
  } catch (_) {
    next(new Error('Authentication required'));
  }
});

io.on('connection', (socket) => {
  const senderId = socket.user._id.toString();
  socket.join(senderId);
  const expiry = setInterval(() => {
    if (Date.now() >= socket.expiresAt) socket.disconnect(true);
  }, 30000);
  socket.once('disconnect', () => clearInterval(expiry));
  socket.on('send_message', async (payload, acknowledge) => {
    try {
      const { receiverId, message } = payload || {};
      if (
        Date.now() >= socket.expiresAt ||
        typeof message !== 'string' ||
        !message.trim() ||
        message.length > 2000 ||
        !(await canChat(senderId, receiverId))
      ) {
        if (typeof acknowledge === 'function')
          acknowledge({ error: 'Invalid recipient or message' });
        return;
      }
      const newMessage = await Message.create({ senderId, receiverId, message: message.trim() });
      io.to(receiverId).emit('receive_message', newMessage);
      io.to(senderId).emit('receive_message', newMessage);
      if (typeof acknowledge === 'function') acknowledge({ ok: true });
    } catch (error) {
      console.error('Error saving message:', error);
      if (typeof acknowledge === 'function') acknowledge({ error: 'Message failed' });
    }
  });
});

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  const required = ['MONGO_URI', 'JWT_SECRET', 'CLIENT_ORIGIN'];
  if (!['off', 'pages'].includes(process.env.RESUME_UPLOADS)) {
    required.push('CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET');
    if (process.env.NODE_ENV === 'production') required.push('CLAMSCAN_COMMAND');
  }
  const missing = required.filter(
    (key) => !process.env[key] || process.env[key].startsWith('replace-with-'),
  );
  if (
    missing.length ||
    (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32)
  ) {
    console.error(
      `Invalid server configuration: ${missing.join(', ') || 'JWT_SECRET must be at least 32 characters'}`,
    );
    process.exit(1);
  }
  connectDB().then(() => {
    const stopEmail = require('./mail/digest').schedule();
    const stopFeeds = feeds.startScheduler(app.locals);
    function shutdown() {
      stopEmail();
      stopFeeds();
      setTimeout(() => process.exit(1), 25000).unref();
      io.close(async () => {
        await mongoose.disconnect();
        process.exit(0);
      });
    }
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
    server.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
    });
  });
}
module.exports = { app, server, io };
