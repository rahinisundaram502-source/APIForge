const express = require('express');
const Collection = require('../models/Collection');
const Request = require('../models/Request');
const Test = require('../models/Test');
const TestResult = require('../models/TestResult');
const Monitor = require('../models/Monitor');
const MonitorResult = require('../models/MonitorResult');
const { isValidObjectId } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ALLOWED_METHODS } = require('../services/httpRunner');
const { stopMonitorJob } = require('../services/monitorScheduler');
const { formatRequestDoc } = require('./collections');

const router = express.Router();

router.use(requireAuth);

function validateRequestPayload(bodyData) {
  const name = typeof bodyData?.name === 'string' ? bodyData.name.trim() : '';
  const method = String(bodyData?.method || 'GET').toUpperCase().trim();
  const url = typeof bodyData?.url === 'string' ? bodyData.url.trim() : '';
  const collectionId = String(bodyData?.collectionId || '').trim();
  const queryParams = Array.isArray(bodyData?.queryParams) ? bodyData.queryParams : [];
  const headers = Array.isArray(bodyData?.headers) ? bodyData.headers : [];
  const bearerToken = typeof bodyData?.bearerToken === 'string' ? bodyData.bearerToken : '';
  const body = typeof bodyData?.body === 'string' ? bodyData.body : '';

  if (!name) {
    return { error: 'Request name is required.' };
  }
  if (!isValidObjectId(collectionId)) {
    return { error: 'Please select a valid collection.' };
  }
  if (!ALLOWED_METHODS.includes(method)) {
    return { error: `Unsupported HTTP method "${method}".` };
  }
  if (!url) {
    return { error: 'Request URL is required.' };
  }
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return { error: 'Request URL must start with http:// or https://.' };
    }
  } catch {
    return { error: 'Invalid request URL. Include http:// or https://.' };
  }

  if (method !== 'GET' && body.trim().length > 0) {
    try {
      JSON.parse(body);
    } catch (err) {
      return { error: `Invalid JSON body: ${err.message}` };
    }
  }

  return {
    data: {
      name,
      method,
      url,
      collectionId,
      queryParams,
      headers,
      bearerToken,
      body,
    },
  };
}

// POST /api/requests — Save a new request inside a collection owned by the user
router.post('/', async (req, res) => {
  try {
    const { error, data } = validateRequestPayload(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    const collection = await Collection.findOne({
      _id: data.collectionId,
      userId: req.user.id,
    }).lean();

    if (!collection) {
      return res.status(404).json({ error: 'Selected collection not found.' });
    }

    const saved = await Request.create({
      userId: req.user.id,
      collectionId: data.collectionId,
      name: data.name,
      method: data.method,
      url: data.url,
      queryParams: data.queryParams,
      headers: data.headers,
      bearerToken: data.bearerToken,
      body: data.body,
      lastResponse: req.body?.lastResponse || null,
    });

    return res.status(201).json({ request: formatRequestDoc(saved) });
  } catch (err) {
    console.error('Create request error:', err);
    return res.status(500).json({ error: 'Failed to save request.' });
  }
});

// GET /api/requests/:id — Open a single saved request
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid request ID.' });
    }

    const doc = await Request.findOne({ _id: id, userId: req.user.id }).lean();
    if (!doc) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    return res.json({ request: formatRequestDoc(doc) });
  } catch (err) {
    console.error('Get request error:', err);
    return res.status(500).json({ error: 'Failed to load request.' });
  }
});

// PUT /api/requests/:id — Update an existing saved request
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid request ID.' });
    }

    const existing = await Request.findOne({ _id: id, userId: req.user.id });
    if (!existing) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    const { error, data } = validateRequestPayload(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    const collection = await Collection.findOne({
      _id: data.collectionId,
      userId: req.user.id,
    }).lean();

    if (!collection) {
      return res.status(404).json({ error: 'Selected collection not found.' });
    }

    existing.collectionId = data.collectionId;
    existing.name = data.name;
    existing.method = data.method;
    existing.url = data.url;
    existing.queryParams = data.queryParams;
    existing.headers = data.headers;
    existing.bearerToken = data.bearerToken;
    existing.body = data.body;
    if (req.body?.lastResponse !== undefined) {
      existing.lastResponse = req.body.lastResponse || null;
    }

    await existing.save();

    return res.json({ request: formatRequestDoc(existing) });
  } catch (err) {
    console.error('Update request error:', err);
    return res.status(500).json({ error: 'Failed to update request.' });
  }
});

// DELETE /api/requests/:id — Delete a saved request and all its related tests and monitors
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid request ID.' });
    }

    const existing = await Request.findOne({ _id: id, userId: req.user.id }).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    const affectedMonitors = await Monitor.find({
      requestId: id,
      userId: req.user.id,
    })
      .select('_id')
      .lean();

    const monitorIds = affectedMonitors.map((m) => m._id);
    for (const monitorId of monitorIds) {
      stopMonitorJob(String(monitorId));
    }

    await Promise.all([
      monitorIds.length > 0
        ? MonitorResult.deleteMany({ monitorId: { $in: monitorIds }, userId: req.user.id })
        : Promise.resolve(),
      Monitor.deleteMany({ requestId: id, userId: req.user.id }),
      TestResult.deleteMany({ requestId: id, userId: req.user.id }),
      Test.deleteMany({ requestId: id, userId: req.user.id }),
      Request.deleteOne({ _id: id, userId: req.user.id }),
    ]);

    return res.json({ message: 'Request deleted.' });
  } catch (err) {
    console.error('Delete request error:', err);
    return res.status(500).json({ error: 'Failed to delete request.' });
  }
});

module.exports = router;
