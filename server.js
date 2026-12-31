
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

dotenv.config();

const app = express();

app.set('trust proxy', 1);
app.use(helmet());

// ── CORS Configuration ──────────────────────────────────────
const allowedOrigins = [
  process.env.CLIENT_URL,
  'https://formtrack-frontend.vercel.app',
  'https://formtrack-frontend-pmb1jj0v9-bolt-sudos-projects.vercel.app',
  'http://localhost:3000'
].filter(Boolean);

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.log('Blocked by CORS:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

// ── Global Rate Limiter ─────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests, please try again later.'
  }
});

app.use(globalLimiter);

// ── Authentication Rate Limiter ─────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts, please try again later.'
  }
});

app.use(express.json());

// ── Load all models first ───────────────────────────────────
require('./models/User');
require('./models/Form');
require('./models/Submission');
require('./models/Fine');
require('./models/Notification');
require('./models/LeaderboardEntry');

// ── Routes ──────────────────────────────────────────────────
app.use('/api/auth', authLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/forms', require('./routes/forms'));
app.use('/api/submissions', require('./routes/submissions'));
app.use('/api/students', require('./routes/students'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/fines', require('./routes/fines'));
app.use('/api/leaderboard', require('./routes/leaderboard'));
app.use('/api/ai', require('./routes/aiRoutes'));

// ── Health Check ────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    message: 'FormTrack API running',
    version: '1.0.0'
  });
});

app.get('/api/ping', (req, res) => {
  res.json({
    success: true,
    message: 'pong',
    time: new Date().toISOString()
  });
});

// ── Error Handler ───────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    message: 'Internal server error.'
  });
});

// ── MongoDB Connection ──────────────────────────────────────
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);

      // Start scheduler after server is listening
      const { startScheduler } = require('./utils/scheduler');
      startScheduler();
    });
  })
  .catch(err => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });

module.exports = app;
