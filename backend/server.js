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
const { rateLimit } = require('express-rate-limit');

// Load env vars
dotenv.config();

const app = express();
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
        'script-src': ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'], // Allow scripts if needed too
        'img-src': ["'self'", 'data:', 'https://res.cloudinary.com'], // Allow Cloudinary images
      },
    },
  }),
);

// Basic Route
app.get('/', (req, res) => {
  res.send('API is running...');
});
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/ready', (req, res) =>
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
    status: mongoose.connection.readyState === 1 ? 'ready' : 'database unavailable',
  }),
);
app.use(
  '/api/auth/login',
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false }),
);
app.use(
  '/api/auth/register',
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false }),
);

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/jobs', require('./routes/jobRoutes'));
app.use('/api/resume', require('./routes/resumeRoutes'));
app.use('/api/applications', require('./routes/applicationRoutes'));
app.use('/api/chat', require('./routes/chatRoutes'));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Request too large' });
  if (error.code === 11000) return res.status(409).json({ message: 'Record already exists' });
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
    const user = await User.findById(decoded.id).select('_id role');
    if (!user) return next(new Error('Authentication required'));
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
        if (typeof acknowledge === 'function') acknowledge({ error: 'Invalid recipient or message' });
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
  const required = [
    'MONGO_URI',
    'JWT_SECRET',
    'CLIENT_ORIGIN',
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
  ];
  if (process.env.NODE_ENV === 'production') required.push('CLAMSCAN_COMMAND');
  const missing = required.filter(
    (key) => !process.env[key] || process.env[key].startsWith('replace-with-'),
  );
  if (missing.length || (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32)) {
    console.error(
      `Invalid server configuration: ${missing.join(', ') || 'JWT_SECRET must be at least 32 characters'}`,
    );
    process.exit(1);
  }
  connectDB().then(() => {
    server.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
    });
  });
}
module.exports = { app, server, io };
