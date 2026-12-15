const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');

const { connectDB } = require('./db');
const authRoutes = require('./routes/auth');
const proxyRoutes = require('./routes/proxy');
const collectionRoutes = require('./routes/collections');
const requestRoutes = require('./routes/requests');
const testRoutes = require('./routes/tests');
const docsRoutes = require('./routes/docs');
const monitorRoutes = require('./routes/monitors');
const dashboardRoutes = require('./routes/dashboard');
const { initMonitorScheduler } = require('./services/monitorScheduler');

if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET in server/.env');
  process.exit(1);
}

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const isHosted = Boolean(process.env.RENDER) || process.env.NODE_ENV === 'production';
// Bind to 0.0.0.0 when hosted (Render/production), otherwise stay on loopback 127.0.0.1
const HOST = isHosted ? '0.0.0.0' : '127.0.0.1';

const envOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins =
  envOrigins.length > 0
    ? isHosted
      ? envOrigins
      : Array.from(new Set([...envOrigins, 'http://127.0.0.1:5173']))
    : ['http://localhost:5173', 'http://127.0.0.1:5173'];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
  })
);

app.use(express.json({ limit: '2mb' }));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'APIForge' });
});

// Application routes
app.use('/api/auth', authRoutes);
app.use('/api/proxy', proxyRoutes);
app.use('/api/collections', collectionRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/tests', testRoutes);
app.use('/api/docs', docsRoutes);
app.use('/api/monitors', monitorRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Global JSON parse / error fallback
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  console.error('Unhandled server error:', err);
  return res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  try {
    await connectDB();
    app.listen(PORT, HOST, () => {
      console.log(`APIForge server running at http://${HOST}:${PORT}`);
      initMonitorScheduler();
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
