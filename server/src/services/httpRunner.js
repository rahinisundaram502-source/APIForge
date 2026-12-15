const ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const REQUEST_TIMEOUT_MS = 10000;

/**
 * Custom error class carrying an HTTP status code for API responses.
 */
class HttpRunnerError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'HttpRunnerError';
    this.statusCode = statusCode;
  }
}

/**
 * Validates and executes an outbound HTTP request on the server (avoids browser CORS).
 * Enforces a strict 10-second timeout and returns status, timing, size, headers, and body.
 */
async function executeHttpRequest({
  method = 'GET',
  url = '',
  queryParams = [],
  headers = [],
  bearerToken = '',
  body = '',
}) {
  const normalizedMethod = String(method || 'GET').toUpperCase().trim();
  if (!ALLOWED_METHODS.includes(normalizedMethod)) {
    throw new HttpRunnerError(
      `Unsupported HTTP method "${normalizedMethod}". Allowed: ${ALLOWED_METHODS.join(', ')}.`,
      400
    );
  }

  const rawUrl = String(url || '').trim();
  if (!rawUrl) {
    throw new HttpRunnerError('URL is required.', 400);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new HttpRunnerError(
      'Invalid URL. Include http:// or https:// (for example: https://jsonplaceholder.typicode.com/posts/1).',
      400
    );
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new HttpRunnerError('Only http:// and https:// URLs are supported.', 400);
  }

  // Append enabled query parameters
  if (Array.isArray(queryParams)) {
    for (const row of queryParams) {
      if (!row || row.enabled === false) continue;
      const key = String(row.key || '').trim();
      if (!key) continue;
      parsedUrl.searchParams.append(key, String(row.value ?? ''));
    }
  }

  // Build request headers
  const finalHeaders = {};
  if (Array.isArray(headers)) {
    for (const row of headers) {
      if (!row || row.enabled === false) continue;
      const key = String(row.key || '').trim();
      if (!key) continue;
      finalHeaders[key] = String(row.value ?? '');
    }
  }

  const trimmedToken = String(bearerToken || '').trim();
  if (trimmedToken) {
    finalHeaders.Authorization = `Bearer ${trimmedToken}`;
  }

  // Validate JSON body when provided on non-GET requests (or if user entered a body)
  let requestBody;
  const trimmedBody = typeof body === 'string' ? body.trim() : '';
  if (normalizedMethod !== 'GET' && trimmedBody.length > 0) {
    try {
      const parsedJson = JSON.parse(trimmedBody);
      requestBody = JSON.stringify(parsedJson);
    } catch (err) {
      throw new HttpRunnerError(`Invalid JSON body: ${err.message}`, 400);
    }

    const hasContentType = Object.keys(finalHeaders).some(
      (k) => k.toLowerCase() === 'content-type'
    );
    if (!hasContentType) {
      finalHeaders['Content-Type'] = 'application/json';
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const startTime = Date.now();

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: normalizedMethod,
      headers: finalHeaders,
      body: requestBody,
      signal: controller.signal,
    });

    const buffer = await response.arrayBuffer();
    const timeMs = Date.now() - startTime;
    const sizeBytes = buffer.byteLength;
    const bodyText = Buffer.from(buffer).toString('utf8');

    const responseHeaders = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    let bodyJson = null;
    let isJson = false;
    if (bodyText.trim().length > 0) {
      try {
        bodyJson = JSON.parse(bodyText);
        isJson = true;
      } catch {
        isJson = false;
      }
    }

    return {
      status: response.status,
      statusText: response.statusText || '',
      timeMs,
      sizeBytes,
      headers: responseHeaders,
      bodyText,
      bodyJson,
      isJson,
      finalUrl: parsedUrl.toString(),
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new HttpRunnerError('Request timed out after 10 seconds.', 504);
    }
    throw new HttpRunnerError(
      `Network error reaching target URL: ${err.cause?.message || err.message}`,
      502
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

module.exports = {
  ALLOWED_METHODS,
  REQUEST_TIMEOUT_MS,
  HttpRunnerError,
  executeHttpRequest,
};
