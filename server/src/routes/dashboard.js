const express = require('express');
const mongoose = require('mongoose');
const TestResult = require('../models/TestResult');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/dashboard — Aggregate test run metrics for the logged-in user
router.get('/', async (req, res) => {
  try {
    const userObjectId = new mongoose.Types.ObjectId(req.user.id);

    const [aggRows, recentDocs] = await Promise.all([
      TestResult.aggregate([
        { $match: { userId: userObjectId } },
        {
          $group: {
            _id: null,
            totalRuns: { $sum: 1 },
            passed: { $sum: { $cond: ['$passed', 1, 0] } },
            failed: { $sum: { $cond: ['$passed', 0, 1] } },
            avgResponseTimeMs: { $avg: '$responseTimeMs' },
          },
        },
      ]),
      TestResult.find({ userId: req.user.id })
        .populate('testId', 'name')
        .populate('requestId', 'name method')
        .sort({ _id: -1 })
        .limit(10)
        .lean(),
    ]);

    const summary = aggRows[0] || {
      totalRuns: 0,
      passed: 0,
      failed: 0,
      avgResponseTimeMs: 0,
    };

    return res.json({
      stats: {
        totalRuns: summary.totalRuns || 0,
        passed: summary.passed || 0,
        failed: summary.failed || 0,
        avgResponseTimeMs:
          summary.totalRuns > 0 && summary.avgResponseTimeMs !== null
            ? Math.round(summary.avgResponseTimeMs)
            : 0,
      },
      recentRuns: recentDocs.map((row) => ({
        id: String(row._id),
        testName: row.testId?.name || 'Deleted test',
        requestName: row.requestId?.name || 'Deleted request',
        method: row.requestId?.method || 'GET',
        passed: Boolean(row.passed),
        actualValue: row.actualValue || '',
        responseTimeMs: row.responseTimeMs,
        message: row.message || '',
        executedAt: row.executedAt,
      })),
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    return res.status(500).json({ error: 'Failed to load dashboard metrics.' });
  }
});

module.exports = router;
