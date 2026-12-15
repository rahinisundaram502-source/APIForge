import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

const TEST_TYPE_LABELS = {
  status_equals: 'Status code equals',
  time_below: 'Response time below (ms)',
  json_exists: 'JSON field exists',
  json_equals: 'JSON field equals',
};

function describeRule(test) {
  if (test.type === 'status_equals') return `status === ${test.expectedValue}`;
  if (test.type === 'time_below') return `time < ${test.expectedValue} ms`;
  if (test.type === 'json_exists') return `body.${test.fieldPath} exists`;
  return `body.${test.fieldPath} === "${test.expectedValue}"`;
}

/**
 * Displays, creates, generates (rule-based), edits, and runs tests for a saved request.
 */
export default function TestRunnerPanel({
  requestId,
  lastResponse,
  onResponseUpdated,
  onTestsMetaChange,
}) {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Manual new test form
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('status_equals');
  const [newFieldPath, setNewFieldPath] = useState('');
  const [newExpectedValue, setNewExpectedValue] = useState('200');
  const [adding, setAdding] = useState(false);

  // Rule-based test generation drafts (editable before saving)
  const [drafts, setDrafts] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [savingDrafts, setSavingDrafts] = useState(false);

  // Run-all state
  const [running, setRunning] = useState(false);
  const [runSummary, setRunSummary] = useState(null);
  const [runResultsMap, setRunResultsMap] = useState({});

  useEffect(() => {
    setDrafts([]);
    setRunSummary(null);
    setRunResultsMap({});
    setError('');

    if (!requestId) {
      setTests([]);
      onTestsMetaChange?.({ count: 0, summary: null });
      return;
    }

    setLoading(true);
    apiRequest(`/api/tests?requestId=${requestId}`)
      .then((data) => {
        setTests(data.tests);
        onTestsMetaChange?.({ count: data.tests.length, summary: null });
      })
      .catch((err) => {
        setError(err.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [requestId]);

  async function handleAddTest(e) {
    e.preventDefault();
    setError('');
    setAdding(true);
    try {
      const data = await apiRequest('/api/tests', {
        method: 'POST',
        body: JSON.stringify({
          requestId,
          name: newName,
          type: newType,
          fieldPath: newFieldPath,
          expectedValue: newExpectedValue,
        }),
      });
      const updated = [...tests, ...data.tests];
      setTests(updated);
      onTestsMetaChange?.({ count: updated.length, summary: runSummary });
      setNewName('');
      setNewFieldPath('');
      if (newType === 'json_equals') {
        setNewExpectedValue('');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function handleDeleteTest(testId) {
    setError('');
    try {
      await apiRequest(`/api/tests/${testId}`, { method: 'DELETE' });
      const updated = tests.filter((t) => t.id !== testId);
      setTests(updated);
      onTestsMetaChange?.({ count: updated.length, summary: runSummary });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGenerateTests() {
    setError('');
    setGenerating(true);
    try {
      const data = await apiRequest('/api/tests/generate', {
        method: 'POST',
        body: JSON.stringify({ requestId, lastResponse }),
      });
      setDrafts(data.suggestions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  function updateDraft(index, patch) {
    setDrafts((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  }

  function removeDraft(index) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveDrafts() {
    if (drafts.length === 0) return;
    setError('');
    setSavingDrafts(true);
    try {
      const data = await apiRequest('/api/tests', {
        method: 'POST',
        body: JSON.stringify({
          requestId,
          tests: drafts,
        }),
      });
      const updated = [...tests, ...data.tests];
      setTests(updated);
      setDrafts([]);
      onTestsMetaChange?.({ count: updated.length, summary: runSummary });
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingDrafts(false);
    }
  }

  async function handleRunAll() {
    setError('');
    setRunning(true);
    try {
      const data = await apiRequest('/api/tests/run', {
        method: 'POST',
        body: JSON.stringify({ requestId }),
      });

      const byId = {};
      for (const item of data.results) {
        byId[item.testId] = item;
      }
      setRunResultsMap(byId);
      setRunSummary(data.summary);
      onTestsMetaChange?.({ count: tests.length, summary: data.summary });

      if (data.response && onResponseUpdated) {
        onResponseUpdated(data.response);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  if (!requestId) {
    return (
      <div className="empty-state">
        <strong>Tests</strong>
        <p style={{ marginBottom: 0 }}>
          Save or select a request from Collections to add assertions, generate tests, and run them.
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="tests-header">
        <div>
          <h2 className="panel-title">Tests ({tests.length})</h2>
          <span className="helper-text">
            Assertions run against the live response. Save request edits before running.
          </span>
        </div>

        <div className="tests-actions">
          <button
            type="button"
            className="btn"
            onClick={handleGenerateTests}
            disabled={generating || !lastResponse}
            title={!lastResponse ? 'Send the request first to generate tests' : 'Generate rule-based tests'}
          >
            {generating ? 'Generating...' : 'Generate tests'}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleRunAll}
            disabled={running || tests.length === 0}
          >
            {running ? 'Running...' : 'Run all'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {runSummary && (
        <div
          className={`alert ${runSummary.failed === 0 ? 'alert-success' : 'alert-error'}`}
        >
          <strong>{runSummary.failed === 0 ? 'PASS' : 'FAIL'} — Summary:</strong>{' '}
          {runSummary.passed} of {runSummary.total} passed ({runSummary.failed} failed,{' '}
          {runSummary.responseTimeMs} ms)
        </div>
      )}

      {drafts.length > 0 && (
        <div className="drafts-box">
          <div className="drafts-header">
            <strong>Suggested Tests — Edit before saving ({drafts.length})</strong>
            <div className="tests-actions">
              <button
                type="button"
                className="btn btn-primary btn-small"
                onClick={handleSaveDrafts}
                disabled={savingDrafts}
              >
                {savingDrafts ? 'Saving...' : 'Save selected'}
              </button>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => setDrafts([])}
              >
                Discard
              </button>
            </div>
          </div>

          <div className="drafts-list">
            {drafts.map((draft, idx) => (
              <div key={idx} className="draft-row">
                <input
                  type="text"
                  className="input"
                  value={draft.name}
                  onChange={(e) => updateDraft(idx, { name: e.target.value })}
                  placeholder="Test name"
                />
                <select
                  className="select"
                  value={draft.type}
                  onChange={(e) => updateDraft(idx, { type: e.target.value })}
                >
                  {Object.entries(TEST_TYPE_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
                {draft.type === 'json_exists' || draft.type === 'json_equals' ? (
                  <input
                    type="text"
                    className="input mono"
                    value={draft.fieldPath}
                    onChange={(e) => updateDraft(idx, { fieldPath: e.target.value })}
                    placeholder="Field path (e.g. id)"
                  />
                ) : (
                  <div className="helper-text" style={{ textAlign: 'center' }}>
                    —
                  </div>
                )}
                {draft.type !== 'json_exists' ? (
                  <input
                    type="text"
                    className="input mono"
                    value={draft.expectedValue}
                    onChange={(e) => updateDraft(idx, { expectedValue: e.target.value })}
                    placeholder="Expected value"
                  />
                ) : (
                  <div className="helper-text" style={{ textAlign: 'center' }}>
                    exists
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => removeDraft(idx)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <form className="test-add-form" onSubmit={handleAddTest}>
        <select
          className="select"
          value={newType}
          onChange={(e) => {
            const next = e.target.value;
            setNewType(next);
            if (next === 'status_equals') setNewExpectedValue('200');
            else if (next === 'time_below') setNewExpectedValue('1000');
            else setNewExpectedValue('');
          }}
        >
          {Object.entries(TEST_TYPE_LABELS).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>

        {(newType === 'json_exists' || newType === 'json_equals') && (
          <input
            type="text"
            className="input mono"
            value={newFieldPath}
            onChange={(e) => setNewFieldPath(e.target.value)}
            placeholder="JSON field (e.g. id or user.name)"
          />
        )}

        {newType !== 'json_exists' && (
          <input
            type="text"
            className="input mono"
            value={newExpectedValue}
            onChange={(e) => setNewExpectedValue(e.target.value)}
            placeholder={
              newType === 'status_equals'
                ? 'Expected status (e.g. 200)'
                : newType === 'time_below'
                  ? 'Max ms (e.g. 500)'
                  : 'Expected value'
            }
          />
        )}

        <input
          type="text"
          className="input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Test name (optional)"
        />

        <button type="submit" className="btn" disabled={adding}>
          {adding ? 'Adding...' : 'Add test'}
        </button>
      </form>

      {loading ? (
        <div className="loading-state">Loading tests...</div>
      ) : tests.length === 0 ? (
        <div className="kv-empty">
          No tests saved yet. Add one above or click <strong>Generate tests</strong> after sending a request.
        </div>
      ) : (
        <div className="tests-list">
          {tests.map((test) => {
            const result = runResultsMap[test.id];
            return (
              <div key={test.id} className="test-item">
                <div className="test-item-main">
                  <div className="test-item-title">
                    {result && (
                      <span
                        className={`badge ${result.passed ? 'badge-success' : 'badge-danger'}`}
                      >
                        {result.passed ? 'PASS' : 'FAIL'}
                      </span>
                    )}
                    <strong>{test.name}</strong>
                    <span className="test-rule mono">{describeRule(test)}</span>
                  </div>
                  {result && <div className="helper-text">{result.message}</div>}
                </div>

                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => handleDeleteTest(test.id)}
                >
                  Delete
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
