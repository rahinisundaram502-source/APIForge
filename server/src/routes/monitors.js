const express = require('express');
const Request = require('../models/Request');
const Monitor = require('../models/Monitor');
const MonitorResult = require('../models/MonitorResult');
const { isValidObjectId } = require('../db');
const { requireAuth } = require('../middleware/auth');
const {
  runMonitorCheck,
  startMonitorJob,
  stopMonitorJob,
} = require('../services/monitorScheduler');

const router = express.Router();
const ALLOWED_INTERVALS = [1, 5, 15];

router.use(requireAuth);

async function buildMonitorSummary(monitorDoc) {
  const requestDoc =
    monitorDoc.requestId && monitorDoc.requestId.name
      ? monitorDoc.requestId
      : await Request.findById(monitorDoc.requestId).select('name method url').lean();

  const [recentResults, statsRows] = await Promise.all([
    MonitorResult.find({ monitorId: monitorDoc._id, userId: monitorDoc.userId })
      .sort({ _id: -1 })
      .limit(25)
      .lean(),
    MonitorResult.aggregate([
      { $match: { monitorId: monitorDoc._id, userId: monitorDoc.userId } },
      {
        $group: {
          _id: null,
          totalChecks: { $sum: 1 },
          upChecks: { $sum: { $cond: ['$isUp', 1, 0] } },
          avgTimeMs: { $avg: '$responseTimeMs' },
        },
      },
    ]),
  ]);

  const stats = statsRows[0] || { totalChecks: 0, upChecks: 0, avgTimeMs: null };
  const totalChecks = stats.totalChecks || 0;
  const upChecks = stats.upChecks || 0;
  const uptimePercent =
    totalChecks > 0 ? Math.round((upChecks / totalChecks) * 1000) / 10 : null;

  return {
    id: String(monitorDoc._id),
    requestId: String(requestDoc?._id || monitorDoc.requestId),
    requestName: requestDoc?.name || 'Deleted request',
    method: requestDoc?.method || 'GET',
    url: requestDoc?.url || '',
    intervalMinutes: monitorDoc.intervalMinutes,
    isActive: Boolean(monitorDoc.isActive),
    createdAt: monitorDoc.createdAt,
    totalChecks,
    uptimePercent,
    avgTimeMs: totalChecks > 0 && stats.avgTimeMs !== null ? Math.round(stats.avgTimeMs) : null,
    history: recentResults.map((r) => ({
      id: String(r._id),
      statusCode: r.statusCode,
      responseTimeMs: r.responseTimeMs,
      isUp: Boolean(r.isUp),
      errorMessage: r.errorMessage || '',
      checkedAt: r.checkedAt,
    })),
  };
}

// GET /api/monitors — List user's monitors with uptime %, avg time, and recent history
router.get('/', async (req, res) => {
  try {
    const monitors = await Monitor.find({ userId: req.user.id })
      .populate('requestId', 'name method url')
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    const summaries = await Promise.all(monitors.map(buildMonitorSummary));
    return res.json({ monitors: summaries });
  } catch (err) {
    console.error('List monitors error:', err);
    return res.status(500).json({ error: 'Failed to load monitors.' });
  }
});

// POST /api/monitors — Create a monitor (1, 5, or 15 min) and run an initial check
router.post('/', async (req, res) => {
  try {
    const requestId = String(req.body?.requestId || '').trim();
    const intervalMinutes = Number(req.body?.intervalMinutes);

    if (!isValidObjectId(requestId)) {
      return res.status(400).json({ error: 'Please select a valid saved request.' });
    }
    if (!ALLOWED_INTERVALS.includes(intervalMinutes)) {
      return res.status(400).json({ error: 'Interval must be 1, 5, or 15 minutes.' });
    }

    const savedRequest = await Request.findOne({ _id: requestId, userId: req.user.id }).lean();
    if (!savedRequest) {
      return res.status(404).json({ error: 'Selected request not found.' });
    }

    const created = await Monitor.create({
      userId: req.user.id,
      requestId,
      intervalMinutes,
      isActive: true,
    });

    startMonitorJob(created);
    await runMonitorCheck(String(created._id));

    const populated = await Monitor.findById(created._id)
      .populate('requestId', 'name method url')
      .lean();

    return res.status(201).json({ monitor: await buildMonitorSummary(populated) });
  } catch (err) {
    console.error('Create monitor error:', err);
    return res.status(500).json({ error: 'Failed to create monitor.' });
  }
});

// PATCH /api/monitors/:id/toggle — Pause or resume a monitor
router.patch('/:id/toggle', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid monitor ID.' });
    }

    const existing = await Monitor.findOne({ _id: id, userId: req.user.id });
    if (!existing) {
      return res.status(404).json({ error: 'Monitor not found.' });
    }

    existing.isActive = !existing.isActive;
    await existing.save();

    if (existing.isActive) {
      startMonitorJob(existing);
    } else {
      stopMonitorJob(id);
    }

    const populated = await Monitor.findById(id)
      .populate('requestId', 'name method url')
      .lean();

    return res.json({ monitor: await buildMonitorSummary(populated) });
  } catch (err) {
    console.error('Toggle monitor error:', err);
    return res.status(500).json({ error: 'Failed to toggle monitor.' });
  }
});

// DELETE /api/monitors/:id — Delete a monitor, its stored results, and stop its cron job
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid monitor ID.' });
    }

    const deleted = await Monitor.findOneAndDelete({ _id: id, userId: req.user.id });
    if (!deleted) {
      return res.status(404).json({ error: 'Monitor not found.' });
    }

    stopMonitorJob(id);
    await MonitorResult.deleteMany({ monitorId: id, userId: req.user.id });

    return res.json({ message: 'Monitor deleted.' });
  } catch (err) {
    console.error('Delete monitor error:', err);
    return res.status(500).json({ error: 'Failed to delete monitor.' });
  }
});

// GET /api/monitors/:id/results — Get stored check history for one monitor
router.get('/:id/results', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid monitor ID.' });
    }

    const owned = await Monitor.findOne({ _id: id, userId: req.user.id }).lean();
    if (!owned) {
      return res.status(404).json({ error: 'Monitor not found.' });
    }

    const rows = await MonitorResult.find({ monitorId: id, userId: req.user.id })
      .sort({ _id: -1 })
      .limit(100)
      .lean();

    return res.json({
      results: rows.map((r) => ({
        id: String(r._id),
        statusCode: r.statusCode,
        responseTimeMs: r.responseTimeMs,
        isUp: Boolean(r.isUp),
        errorMessage: r.errorMessage || '',
        checkedAt: r.checkedAt,
      })),
    });
  } catch (err) {
    console.error('Monitor results error:', err);
    return res.status(500).json({ error: 'Failed to load monitor results.' });
  }
});

module.exports = router;
