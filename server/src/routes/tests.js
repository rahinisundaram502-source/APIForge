const express = require('express');
const Request = require('../models/Request');
const Test = require('../models/Test');
const TestResult = require('../models/TestResult');
const { isValidObjectId } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { executeHttpRequest, HttpRunnerError } = require('../services/httpRunner');
const { formatRequestDoc } = require('./collections');
const {
  ALLOWED_TEST_TYPES,
  evaluateTest,
  generateTestSuggestions,
} = require('../services/testEngine');

const router = express.Router();

router.use(requireAuth);

function formatTestDoc(doc) {
  return {
    id: String(doc._id),
    requestId: String(doc.requestId),
    name: doc.name,
    type: doc.type,
    fieldPath: doc.fieldPath || '',
    expectedValue: doc.expectedValue || '',
    createdAt: doc.createdAt,
  };
}

function validateSingleTest(item) {
  const type = String(item?.type || '').trim();
  const fieldPath = String(item?.fieldPath ?? item?.field_path ?? '').trim();
  const expectedValue = String(item?.expectedValue ?? item?.expected_value ?? '').trim();
  let name = String(item?.name || '').trim();

  if (!ALLOWED_TEST_TYPES.includes(type)) {
    return { error: `Invalid test type "${type}".` };
  }

  if (type === 'status_equals' || type === 'time_below') {
    const num = Number(expectedValue);
    if (!expectedValue || !Number.isFinite(num) || num <= 0) {
      return { error: `Test "${type}" requires a positive number.` };
    }
  }

  if (type === 'json_exists' || type === 'json_equals') {
    if (!fieldPath) {
      return { error: `Test "${type}" requires a JSON field path.` };
    }
  }

  if (type === 'json_equals' && expectedValue === '') {
    return { error: 'Test "json_equals" requires an expected value.' };
  }

  if (!name) {
    if (type === 'status_equals') name = `Status equals ${expectedValue}`;
    else if (type === 'time_below') name = `Time below ${expectedValue}ms`;
    else if (type === 'json_exists') name = `Field "${fieldPath}" exists`;
    else name = `Field "${fieldPath}" equals ${expectedValue}`;
  }

  return {
    data: {
      name,
      type,
      fieldPath: type === 'json_exists' || type === 'json_equals' ? fieldPath : '',
      expectedValue: type === 'json_exists' ? '' : expectedValue,
    },
  };
}

// GET /api/tests?requestId=... — List saved tests for a request
router.get('/', async (req, res) => {
  try {
    const requestId = String(req.query.requestId || '').trim();
    if (!isValidObjectId(requestId)) {
      return res.status(400).json({ error: 'Valid requestId query parameter is required.' });
    }

    const ownedRequest = await Request.findOne({ _id: requestId, userId: req.user.id }).lean();
    if (!ownedRequest) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    const docs = await Test.find({ requestId, userId: req.user.id }).sort({ _id: 1 }).lean();
    return res.json({ tests: docs.map(formatTestDoc) });
  } catch (err) {
    console.error('List tests error:', err);
    return res.status(500).json({ error: 'Failed to load tests.' });
  }
});

// POST /api/tests — Save one test or an array of edited tests for a request
router.post('/', async (req, res) => {
  try {
    const requestId = String(req.body?.requestId || '').trim();
    if (!isValidObjectId(requestId)) {
      return res.status(400).json({ error: 'Valid requestId is required.' });
    }

    const ownedRequest = await Request.findOne({ _id: requestId, userId: req.user.id }).lean();
    if (!ownedRequest) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    const rawItems = Array.isArray(req.body?.tests) ? req.body.tests : [req.body];
    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'Provide at least one test to save.' });
    }

    const docsToInsert = [];
    for (const item of rawItems) {
      const check = validateSingleTest(item);
      if (check.error) {
        return res.status(400).json({ error: check.error });
      }
      docsToInsert.push({
        userId: req.user.id,
        requestId,
        ...check.data,
      });
    }

    const created = await Test.insertMany(docsToInsert);
    return res.status(201).json({ tests: created.map(formatTestDoc) });
  } catch (err) {
    console.error('Create tests error:', err);
    return res.status(500).json({ error: 'Failed to save tests.' });
  }
});

// DELETE /api/tests/:id — Delete a saved test and its stored results
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid test ID.' });
    }

    const deleted = await Test.findOneAndDelete({ _id: id, userId: req.user.id });
    if (!deleted) {
      return res.status(404).json({ error: 'Test not found.' });
    }

    await TestResult.deleteMany({ testId: id, userId: req.user.id });
    return res.json({ message: 'Test deleted.' });
  } catch (err) {
    console.error('Delete test error:', err);
    return res.status(500).json({ error: 'Failed to delete test.' });
  }
});

// POST /api/tests/generate — Suggest editable rule-based tests from last response
router.post('/generate', async (req, res) => {
  try {
    const requestId = req.body?.requestId ? String(req.body.requestId).trim() : '';
    let lastResponse = req.body?.lastResponse || null;

    if (!lastResponse && requestId) {
      if (!isValidObjectId(requestId)) {
        return res.status(400).json({ error: 'Invalid requestId.' });
      }
      const doc = await Request.findOne({ _id: requestId, userId: req.user.id })
        .select('lastResponse')
        .lean();
      if (!doc) {
        return res.status(404).json({ error: 'Request not found.' });
      }
      lastResponse = doc.lastResponse || null;
    }

    if (!lastResponse || typeof lastResponse.status !== 'number') {
      return res.status(400).json({
        error: 'Send the request first so tests can be generated from the last response.',
      });
    }

    const suggestions = generateTestSuggestions(lastResponse);
    return res.json({ suggestions });
  } catch (err) {
    console.error('Generate tests error:', err);
    return res.status(500).json({ error: 'Failed to generate tests.' });
  }
});

// POST /api/tests/run — Execute request live and run all saved tests for it
router.post('/run', async (req, res) => {
  try {
    const requestId = String(req.body?.requestId || '').trim();
    if (!isValidObjectId(requestId)) {
      return res.status(400).json({ error: 'Valid requestId is required.' });
    }

    const requestDoc = await Request.findOne({ _id: requestId, userId: req.user.id }).lean();
    if (!requestDoc) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    const testDocs = await Test.find({ requestId, userId: req.user.id })
      .sort({ _id: 1 })
      .lean();
    if (testDocs.length === 0) {
      return res.status(400).json({ error: 'Add at least one test before running.' });
    }

    const savedRequest = formatRequestDoc(requestDoc);

    let response;
    try {
      response = await executeHttpRequest({
        method: savedRequest.method,
        url: savedRequest.url,
        queryParams: savedRequest.queryParams,
        headers: savedRequest.headers,
        bearerToken: savedRequest.bearerToken,
        body: savedRequest.body,
      });
    } catch (err) {
      if (err instanceof HttpRunnerError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error('Test run HTTP error:', err);
      return res.status(500).json({ error: 'Failed to execute request for tests.' });
    }

    await Request.updateOne(
      { _id: requestId, userId: req.user.id },
      { lastResponse: response }
    );

    const resultsToInsert = [];
    const results = [];

    for (const testDoc of testDocs) {
      const outcome = evaluateTest(testDoc, response);
      resultsToInsert.push({
        userId: req.user.id,
        requestId,
        testId: testDoc._id,
        passed: outcome.passed,
        actualValue: outcome.actualValue,
        responseTimeMs: response.timeMs,
        message: outcome.message,
      });
      results.push({
        testId: String(testDoc._id),
        name: testDoc.name,
        type: testDoc.type,
        passed: outcome.passed,
        actualValue: outcome.actualValue,
        message: outcome.message,
      });
    }

    await TestResult.insertMany(resultsToInsert);

    const passedCount = results.filter((r) => r.passed).length;
    return res.json({
      response,
      results,
      summary: {
        total: results.length,
        passed: passedCount,
        failed: results.length - passedCount,
        responseTimeMs: response.timeMs,
      },
    });
  } catch (err) {
    console.error('Run tests error:', err);
    return res.status(500).json({ error: 'Failed to run tests.' });
  }
});

module.exports = router;
