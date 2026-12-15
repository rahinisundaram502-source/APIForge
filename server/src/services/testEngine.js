const ALLOWED_TEST_TYPES = ['status_equals', 'time_below', 'json_exists', 'json_equals'];

/**
 * Resolves a dot-separated path (e.g. "user.name" or "id") inside a JSON object/array.
 */
function getNestedField(data, fieldPath) {
  if (data === null || data === undefined) {
    return { found: false, value: undefined };
  }
  const parts = String(fieldPath || '')
    .split('.')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return { found: false, value: undefined };
  }

  let current = data;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return { found: false, value: undefined };
    }
    if (!Object.prototype.hasOwnProperty.call(current, part)) {
      return { found: false, value: undefined };
    }
    current = current[part];
  }

  return { found: true, value: current };
}

function formatActualValue(value) {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * Evaluates a single test assertion against an HTTP response object.
 */
function evaluateTest(test, response) {
  const type = test.type;
  const fieldPath = test.field_path ?? test.fieldPath ?? '';
  const expectedValue = String(test.expected_value ?? test.expectedValue ?? '');

  if (type === 'status_equals') {
    const expectedNum = Number(expectedValue);
    const actualNum = Number(response.status);
    const passed = actualNum === expectedNum;
    return {
      passed,
      actualValue: String(actualNum),
      message: passed
        ? `Status ${actualNum} equals ${expectedNum}`
        : `Expected status ${expectedNum}, got ${actualNum}`,
    };
  }

  if (type === 'time_below') {
    const limitMs = Number(expectedValue);
    const actualMs = Number(response.timeMs);
    const passed = actualMs < limitMs;
    return {
      passed,
      actualValue: `${actualMs} ms`,
      message: passed
        ? `Response time ${actualMs}ms is below ${limitMs}ms`
        : `Response time ${actualMs}ms is not below ${limitMs}ms`,
    };
  }

  if (type === 'json_exists') {
    if (!response.isJson || response.bodyJson === null || response.bodyJson === undefined) {
      return {
        passed: false,
        actualValue: 'Non-JSON body',
        message: 'Response body is not valid JSON',
      };
    }
    const { found, value } = getNestedField(response.bodyJson, fieldPath);
    const passed = found && value !== undefined;
    return {
      passed,
      actualValue: found ? formatActualValue(value) : 'missing',
      message: passed
        ? `Field "${fieldPath}" exists`
        : `Field "${fieldPath}" was not found in JSON response`,
    };
  }

  if (type === 'json_equals') {
    if (!response.isJson || response.bodyJson === null || response.bodyJson === undefined) {
      return {
        passed: false,
        actualValue: 'Non-JSON body',
        message: 'Response body is not valid JSON',
      };
    }
    const { found, value } = getNestedField(response.bodyJson, fieldPath);
    if (!found) {
      return {
        passed: false,
        actualValue: 'missing',
        message: `Field "${fieldPath}" was not found in JSON response`,
      };
    }
    const actualStr = formatActualValue(value);
    const passed = actualStr === expectedValue;
    return {
      passed,
      actualValue: actualStr,
      message: passed
        ? `Field "${fieldPath}" equals "${expectedValue}"`
        : `Expected "${fieldPath}" to equal "${expectedValue}", got "${actualStr}"`,
    };
  }

  return {
    passed: false,
    actualValue: '',
    message: `Unsupported test type "${type}"`,
  };
}

/**
 * Generates editable test suggestions from the last HTTP response using plain deterministic rules.
 */
function generateTestSuggestions(lastResponse) {
  const suggestions = [];

  // 1. Status code check
  if (typeof lastResponse.status === 'number') {
    suggestions.push({
      name: `Status is ${lastResponse.status}`,
      type: 'status_equals',
      fieldPath: '',
      expectedValue: String(lastResponse.status),
    });
  }

  // 2. Response time threshold (rounded up to a comfortable 100ms bucket, minimum 500ms)
  const rawTime = Number(lastResponse.timeMs) || 0;
  const suggestedLimit = Math.max(500, Math.ceil((rawTime * 2) / 100) * 100);
  suggestions.push({
    name: `Response time < ${suggestedLimit}ms`,
    type: 'time_below',
    fieldPath: '',
    expectedValue: String(suggestedLimit),
  });

  // 3. Top-level JSON field checks (for plain JSON objects, up to 6 fields)
  if (
    lastResponse.isJson &&
    lastResponse.bodyJson &&
    typeof lastResponse.bodyJson === 'object' &&
    !Array.isArray(lastResponse.bodyJson)
  ) {
    const entries = Object.entries(lastResponse.bodyJson).slice(0, 6);
    for (const [key, val] of entries) {
      suggestions.push({
        name: `Field "${key}" exists`,
        type: 'json_exists',
        fieldPath: key,
        expectedValue: '',
      });

      // Suggest an equality check for concise primitive values
      const isPrimitive =
        val === null ||
        typeof val === 'string' ||
        typeof val === 'number' ||
        typeof val === 'boolean';
      if (isPrimitive) {
        const strVal = val === null ? 'null' : String(val);
        if (strVal.length <= 80) {
          suggestions.push({
            name: `Field "${key}" equals ${strVal}`,
            type: 'json_equals',
            fieldPath: key,
            expectedValue: strVal,
          });
        }
      }
    }
  }

  return suggestions;
}

module.exports = {
  ALLOWED_TEST_TYPES,
  getNestedField,
  evaluateTest,
  generateTestSuggestions,
};
