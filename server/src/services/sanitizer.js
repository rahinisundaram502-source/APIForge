const SENSITIVE_KEY_PATTERN =
  /password|passwd|pwd|token|access_token|refresh_token|secret|api[-_]?key|authorization|cookie|set-cookie/i;

const MASK = '•••••••• (hidden)';

/**
 * Recursively masks values of sensitive keys (tokens, passwords, secrets, API keys)
 * inside parsed JSON objects or arrays.
 */
function sanitizeValue(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = MASK;
      } else {
        out[k] = sanitizeValue(v);
      }
    }
    return out;
  }
  return value;
}

/**
 * Sanitizes an array of { key, value, enabled } rows (query params or headers).
 */
function sanitizeKeyValueRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => row && row.enabled !== false && String(row.key || '').trim())
    .map((row) => {
      const key = String(row.key).trim();
      const val = String(row.value ?? '');
      return {
        key,
        value: SENSITIVE_KEY_PATTERN.test(key) ? MASK : val,
      };
    });
}

/**
 * Sanitizes a header map object (e.g. response headers).
 */
function sanitizeHeaderMap(headerMap) {
  if (!headerMap || typeof headerMap !== 'object') return {};
  const result = {};
  for (const [key, val] of Object.entries(headerMap)) {
    result[key] = SENSITIVE_KEY_PATTERN.test(key) ? MASK : val;
  }
  return result;
}

/**
 * Sanitizes a JSON string or raw text body.
 */
function sanitizeBodyText(rawText) {
  if (!rawText || !String(rawText).trim()) return '';
  try {
    const parsed = JSON.parse(rawText);
    return JSON.stringify(sanitizeValue(parsed), null, 2);
  } catch {
    return rawText;
  }
}

/**
 * Masks sensitive query parameters (e.g. token, password, api_key) in a URL
 * and appends any sanitized queryParams rows.
 */
function sanitizeDocumentedUrl(rawUrl, sanitizedParams = []) {
  try {
    const parsed = new URL(rawUrl);
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        parsed.searchParams.set(key, 'HIDDEN');
      }
    }
    for (const p of sanitizedParams) {
      parsed.searchParams.append(p.key, p.value === MASK ? 'HIDDEN' : p.value);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

module.exports = {
  MASK,
  sanitizeValue,
  sanitizeKeyValueRows,
  sanitizeHeaderMap,
  sanitizeBodyText,
  sanitizeDocumentedUrl,
};
