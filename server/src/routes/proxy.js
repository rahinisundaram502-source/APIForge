const express = require('express');
const Request = require('../models/Request');
const { isValidObjectId } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { executeHttpRequest, HttpRunnerError } = require('../services/httpRunner');

const router = express.Router();

// POST /api/proxy/send — Execute an HTTP request from the server to avoid browser CORS
router.post('/send', requireAuth, async (req, res) => {
  try {
    const { method, url, queryParams, headers, bearerToken, body, requestId } = req.body || {};
    const result = await executeHttpRequest({
      method,
      url,
      queryParams,
      headers,
      bearerToken,
      body,
    });

    // If the user ran a saved request, store its latest response as the example response
    const idStr = requestId ? String(requestId).trim() : '';
    if (isValidObjectId(idStr)) {
      await Request.findOneAndUpdate(
        { _id: idStr, userId: req.user.id },
        { lastResponse: result }
      );
    }

    return res.json(result);
  } catch (err) {
    if (err instanceof HttpRunnerError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Proxy error:', err);
    return res.status(500).json({ error: 'Unexpected error while sending request.' });
  }
});

module.exports = router;
