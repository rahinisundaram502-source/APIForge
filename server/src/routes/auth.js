const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isValidObjectId } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Helper to sign a 7-day JWT for an authenticated user
function signToken(user) {
  return jwt.sign(
    { id: String(user._id), email: user.email, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    if (
      typeof req.body?.name !== 'string' ||
      typeof req.body?.email !== 'string' ||
      typeof req.body?.password !== 'string'
    ) {
      return res.status(400).json({ error: 'Name, email, and password must be strings.' });
    }

    const name = req.body.name.trim();
    const email = req.body.email.trim().toLowerCase();
    const password = req.body.password;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (!email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({ name, email, passwordHash });

    const user = { id: String(created._id), name: created.name, email: created.email };
    const token = signToken(created);

    return res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Failed to register user.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    if (typeof req.body?.email !== 'string' || typeof req.body?.password !== 'string') {
      return res.status(400).json({ error: 'Email and password must be strings.' });
    }

    const email = req.body.email.trim().toLowerCase();
    const password = req.body.password;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const row = await User.findOne({ email });
    if (!row) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matches = await bcrypt.compare(password, row.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = { id: String(row._id), name: row.name, email: row.email };
    const token = signToken(row);

    return res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to log in.' });
  }
});

// POST /api/auth/logout
router.post('/logout', requireAuth, (req, res) => {
  return res.json({ message: 'Logged out successfully.' });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    if (!isValidObjectId(req.user.id)) {
      return res.status(401).json({ error: 'Invalid user session.' });
    }

    const user = await User.findById(req.user.id).select('name email createdAt').lean();
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        created_at: user.createdAt,
      },
    });
  } catch (err) {
    console.error('Auth /me error:', err);
    return res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

module.exports = router;
