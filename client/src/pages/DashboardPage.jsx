import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

/**
 * Displays overall test run metrics: total runs, passed, failed, and average response time.
 */
export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [recentRuns, setRecentRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/dashboard');
      setStats(data.stats);
      setRecentRuns(data.recentRuns || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            Summary across all test runs executed in your workspace.
          </p>
        </div>
        <button type="button" className="btn" onClick={loadDashboard} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading-state">Loading dashboard metrics...</div>
      ) : !stats ? null : (
        <>
          <div className="stats-grid">
            <div className="card stat-card">
              <div className="stat-label">Total Runs</div>
              <div className="stat-value">{stats.totalRuns}</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Passed</div>
              <div className="stat-value stat-success">{stats.passed}</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Failed</div>
              <div className="stat-value stat-danger">{stats.failed}</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Average Response Time</div>
              <div className="stat-value">{stats.avgResponseTimeMs} ms</div>
            </div>
          </div>

          {recentRuns.length === 0 ? (
            <div className="empty-state">
              <strong>No test runs yet</strong>
              <p style={{ marginBottom: 0 }}>
                Open a saved request in Workspace and click <strong>Run all</strong> to record test runs.
              </p>
            </div>
          ) : (
            <div className="card">
              <h2 className="panel-title" style={{ marginBottom: '12px' }}>
                Recent Test Runs
              </h2>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Test</th>
                    <th>Result</th>
                    <th>Time</th>
                    <th>Executed At</th>
                  </tr>
                </thead>
                <tbody>
                  {recentRuns.map((run) => (
                    <tr key={run.id}>
                      <td>
                        <span className={`method-pill method-${run.method.toLowerCase()}`}>
                          {run.method}
                        </span>{' '}
                        {run.requestName}
                      </td>
                      <td>{run.testName}</td>
                      <td>
                        <span className={`badge ${run.passed ? 'badge-success' : 'badge-danger'}`}>
                          {run.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                      <td>{run.responseTimeMs} ms</td>
                      <td className="mono">{new Date(run.executedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
