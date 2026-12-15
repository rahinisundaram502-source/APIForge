const express = require('express');
const Collection = require('../models/Collection');
const Request = require('../models/Request');
const Test = require('../models/Test');
const TestResult = require('../models/TestResult');
const Monitor = require('../models/Monitor');
const MonitorResult = require('../models/MonitorResult');
const { isValidObjectId } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { stopMonitorJob } = require('../services/monitorScheduler');

const router = express.Router();

function formatRequestDoc(doc) {
  return {
    id: String(doc._id),
    collectionId: String(doc.collectionId),
    name: doc.name,
    method: doc.method,
    url: doc.url,
    queryParams: Array.isArray(doc.queryParams) ? doc.queryParams : [],
    headers: Array.isArray(doc.headers) ? doc.headers : [],
    bearerToken: doc.bearerToken || '',
    body: doc.body || '',
    lastResponse: doc.lastResponse || null,
    updatedAt: doc.updatedAt,
  };
}

router.use(requireAuth);

// GET /api/collections — List all collections and their saved requests for the logged-in user
router.get('/', async (req, res) => {
  try {
    const [collections, requests] = await Promise.all([
      Collection.find({ userId: req.user.id }).sort({ createdAt: 1, _id: 1 }).lean(),
      Request.find({ userId: req.user.id }).sort({ updatedAt: -1, _id: 1 }).lean(),
    ]);

    const requestsByCollection = new Map();
    for (const doc of requests) {
      const formatted = formatRequestDoc(doc);
      if (!requestsByCollection.has(formatted.collectionId)) {
        requestsByCollection.set(formatted.collectionId, []);
      }
      requestsByCollection.get(formatted.collectionId).push(formatted);
    }

    const result = collections.map((c) => ({
      id: String(c._id),
      name: c.name,
      createdAt: c.createdAt,
      requests: requestsByCollection.get(String(c._id)) || [],
    }));

    return res.json({ collections: result });
  } catch (err) {
    console.error('List collections error:', err);
    return res.status(500).json({ error: 'Failed to load collections.' });
  }
});

// POST /api/collections — Create a new collection
router.post('/', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: 'Collection name is required.' });
    }

    const created = await Collection.create({ userId: req.user.id, name });

    return res.status(201).json({
      collection: {
        id: String(created._id),
        name: created.name,
        createdAt: created.createdAt,
        requests: [],
      },
    });
  } catch (err) {
    console.error('Create collection error:', err);
    return res.status(500).json({ error: 'Failed to create collection.' });
  }
});

// PUT /api/collections/:id — Rename a collection
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid collection ID.' });
    }
    if (!name) {
      return res.status(400).json({ error: 'Collection name is required.' });
    }

    const updated = await Collection.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { name },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: 'Collection not found.' });
    }

    return res.json({
      collection: {
        id: String(updated._id),
        name: updated.name,
        createdAt: updated.createdAt,
      },
    });
  } catch (err) {
    console.error('Rename collection error:', err);
    return res.status(500).json({ error: 'Failed to rename collection.' });
  }
});

// DELETE /api/collections/:id — Delete a collection and all related requests, tests, and monitors
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid collection ID.' });
    }

    const collection = await Collection.findOne({ _id: id, userId: req.user.id }).lean();
    if (!collection) {
      return res.status(404).json({ error: 'Collection not found.' });
    }

    const requests = await Request.find({ collectionId: id, userId: req.user.id })
      .select('_id')
      .lean();
    const requestIds = requests.map((r) => r._id);

    if (requestIds.length > 0) {
      const monitors = await Monitor.find({
        requestId: { $in: requestIds },
        userId: req.user.id,
      })
        .select('_id')
        .lean();

      const monitorIds = monitors.map((m) => m._id);
      for (const monitorId of monitorIds) {
        stopMonitorJob(String(monitorId));
      }

      await Promise.all([
        monitorIds.length > 0
          ? MonitorResult.deleteMany({ monitorId: { $in: monitorIds }, userId: req.user.id })
          : Promise.resolve(),
        Monitor.deleteMany({ requestId: { $in: requestIds }, userId: req.user.id }),
        TestResult.deleteMany({ requestId: { $in: requestIds }, userId: req.user.id }),
        Test.deleteMany({ requestId: { $in: requestIds }, userId: req.user.id }),
        Request.deleteMany({ collectionId: id, userId: req.user.id }),
      ]);
    }

    await Collection.deleteOne({ _id: id, userId: req.user.id });

    return res.json({ message: 'Collection deleted.' });
  } catch (err) {
    console.error('Delete collection error:', err);
    return res.status(500).json({ error: 'Failed to delete collection.' });
  }
});

module.exports = router;
module.exports.formatRequestDoc = formatRequestDoc;
