import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

const INTERVAL_OPTIONS = [1, 5, 15];

/**
 * Allows scheduling saved requests every 1, 5, or 15 minutes and inspecting uptime & latency.
 */
export default function MonitorsPage() {
  const [monitors, setMonitors] = useState([]);
  const [savedRequests, setSavedRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(5);
  const [creating, setCreating] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [monitorsData, collectionsData] = await Promise.all([
        apiRequest('/api/monitors'),
        apiRequest('/api/collections'),
      ]);

      setMonitors(monitorsData.monitors);

      const flatRequests = [];
      for (const col of collectionsData.collections) {
        for (const req of col.requests) {
          flatRequests.push({
            ...req,
            collectionName: col.name,
          });
        }
      }
      setSavedRequests(flatRequests);
      if (flatRequests.length > 0 && !selectedRequestId) {
        setSelectedRequestId(String(flatRequests[0].id));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreateMonitor(e) {
    e.preventDefault();
    if (!selectedRequestId) return;
    setError('');
    setCreating(true);
    try {
      const data = await apiRequest('/api/monitors', {
        method: 'POST',
        body: JSON.stringify({
          requestId: selectedRequestId,
          intervalMinutes: Number(intervalMinutes),
        }),
      });
      setMonitors((prev) => [data.monitor, ...prev]);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(monitorId) {
    setError('');
    try {
      const data = await apiRequest(`/api/monitors/${monitorId}/toggle`, {
        method: 'PATCH',
      });
      setMonitors((prev) =>
        prev.map((m) => (m.id === monitorId ? data.monitor : m))
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(monitorId) {
    if (!window.confirm('Delete this monitor and its history?')) return;
    setError('');
    try {
      await apiRequest(`/api/monitors/${monitorId}`, { method: 'DELETE' });
      setMonitors((prev) => prev.filter((m) => m.id !== monitorId));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Monitors</h1>
          <p className="page-subtitle">
            Schedule automatic checks for saved requests every 1, 5, or 15 minutes.
          </p>
        </div>

        <button type="button" className="btn" onClick={loadAll} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <form className="card monitor-form" onSubmit={handleCreateMonitor}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="monitor-request">Saved Request</label>
          <select
            id="monitor-request"
            className="select"
            value={selectedRequestId}
            onChange={(e) => setSelectedRequestId(e.target.value)}
            disabled={savedRequests.length === 0}
          >
            {savedRequests.length === 0 ? (
              <option value="">No saved requests available</option>
            ) : (
              savedRequests.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.collectionName}] {r.method} — {r.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="monitor-interval">Interval</label>
          <select
            id="monitor-interval"
            className="select"
            value={intervalMinutes}
            onChange={(e) => setIntervalMinutes(Number(e.target.value))}
          >
            {INTERVAL_OPTIONS.map((mins) => (
              <option key={mins} value={mins}>
                Every {mins} min
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={creating || savedRequests.length === 0}
        >
          {creating ? 'Starting...' : 'Create Monitor'}
        </button>
      </form>

      {loading ? (
        <div className="loading-state">Loading monitors...</div>
      ) : monitors.length === 0 ? (
        <div className="empty-state">
          <strong>No monitors yet</strong>
          <p style={{ marginBottom: 0 }}>
            Save a request in Workspace, then choose it above to start monitoring uptime and response time.
          </p>
        </div>
      ) : (
        <div className="stack-lg">
          {monitors.map((m) => (
            <div key={m.id} className="card">
              <div className="monitor-card-header">
                <div>
                  <div className="doc-endpoint-header">
                    <span className={`method-pill method-${m.method.toLowerCase()}`}>
                      {m.method}
                    </span>
                    <strong>{m.requestName}</strong>
                    <span className={`badge ${m.isActive ? 'badge-success' : 'badge-warning'}`}>
                      {m.isActive ? `Active • Every ${m.intervalMinutes} min` : 'Paused'}
                    </span>
                  </div>
                  <div className="helper-text mono" style={{ marginTop: '4px' }}>
                    {m.url}
                  </div>
                </div>

                <div className="tests-actions">
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => handleToggle(m.id)}
                  >
                    {m.isActive ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-danger"
                    onClick={() => handleDelete(m.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="monitor-metrics">
                <div className="metric-pill">
                  <span className="helper-text">Uptime</span>
                  <strong>{m.uptimePercent !== null ? `${m.uptimePercent}%` : '—'}</strong>
                </div>
                <div className="metric-pill">
                  <span className="helper-text">Average Time</span>
                  <strong>{m.avgTimeMs !== null ? `${m.avgTimeMs} ms` : '—'}</strong>
                </div>
                <div className="metric-pill">
                  <span className="helper-text">Checks Stored</span>
                  <strong>{m.totalChecks}</strong>
                </div>
              </div>

              {m.history.length === 0 ? (
                <div className="kv-empty">No check results recorded yet.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Checked At</th>
                      <th>Result</th>
                      <th>Status</th>
                      <th>Time</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.history.map((h) => (
                      <tr key={h.id}>
                        <td className="mono">{new Date(h.checkedAt).toLocaleString()}</td>
                        <td>
                          <span className={`badge ${h.isUp ? 'badge-success' : 'badge-danger'}`}>
                            {h.isUp ? 'UP (PASS)' : 'DOWN (FAIL)'}
                          </span>
                        </td>
                        <td className="mono">{h.statusCode ?? '—'}</td>
                        <td>{h.responseTimeMs} ms</td>
                        <td className="helper-text">{h.errorMessage || 'OK'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
