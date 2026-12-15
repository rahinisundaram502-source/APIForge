const express = require('express');
const Collection = require('../models/Collection');
const Request = require('../models/Request');
const { isValidObjectId } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { formatRequestDoc } = require('./collections');
const {
  MASK,
  sanitizeValue,
  sanitizeKeyValueRows,
  sanitizeHeaderMap,
  sanitizeBodyText,
  sanitizeDocumentedUrl,
} = require('../services/sanitizer');

const router = express.Router();

router.use(requireAuth);

// GET /api/docs/:collectionId — Return sanitized API documentation for one collection
router.get('/:collectionId', async (req, res) => {
  try {
    const { collectionId } = req.params;
    if (!isValidObjectId(collectionId)) {
      return res.status(400).json({ error: 'Invalid collection ID.' });
    }

    const collection = await Collection.findOne({
      _id: collectionId,
      userId: req.user.id,
    }).lean();

    if (!collection) {
      return res.status(404).json({ error: 'Collection not found.' });
    }

    const docs = await Request.find({
      collectionId,
      userId: req.user.id,
    })
      .sort({ _id: 1 })
      .lean();

    const endpoints = docs.map((doc) => {
      const formatted = formatRequestDoc(doc);
      const sanitizedParams = sanitizeKeyValueRows(formatted.queryParams);
      const sanitizedHeaders = sanitizeKeyValueRows(formatted.headers);

      if (formatted.bearerToken && formatted.bearerToken.trim()) {
        const hasAuthHeader = sanitizedHeaders.some(
          (h) => h.key.toLowerCase() === 'authorization'
        );
        if (!hasAuthHeader) {
          sanitizedHeaders.unshift({
            key: 'Authorization',
            value: `Bearer ${MASK}`,
          });
        }
      }

      const documentedUrl = sanitizeDocumentedUrl(formatted.url, sanitizedParams);

      let exampleResponse = null;
      if (formatted.lastResponse) {
        const lr = formatted.lastResponse;
        let sanitizedExampleBody = '';
        if (lr.isJson && lr.bodyJson !== null && lr.bodyJson !== undefined) {
          sanitizedExampleBody = JSON.stringify(sanitizeValue(lr.bodyJson), null, 2);
        } else {
          sanitizedExampleBody = sanitizeBodyText(lr.bodyText || '');
        }

        exampleResponse = {
          status: lr.status,
          statusText: lr.statusText || '',
          timeMs: lr.timeMs,
          sizeBytes: lr.sizeBytes,
          headers: sanitizeHeaderMap(lr.headers),
          body: sanitizedExampleBody,
        };
      }

      return {
        id: formatted.id,
        name: formatted.name,
        method: formatted.method,
        url: documentedUrl,
        headers: sanitizedHeaders,
        body: sanitizeBodyText(formatted.body),
        exampleResponse,
      };
    });

    return res.json({
      collection: {
        id: String(collection._id),
        name: collection.name,
        createdAt: collection.createdAt,
      },
      endpoints,
    });
  } catch (err) {
    console.error('Docs error:', err);
    return res.status(500).json({ error: 'Failed to load collection documentation.' });
  }
});

module.exports = router;
