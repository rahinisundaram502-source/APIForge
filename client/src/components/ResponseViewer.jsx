import { useState } from 'react';

function formatBytes(bytes) {
  if (bytes == null) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function getStatusBadge(status) {
  if (status >= 200 && status < 300) {
    return { cls: 'badge badge-success', label: 'PASS' };
  }
  if (status >= 300 && status < 400) {
    return { cls: 'badge badge-warning', label: 'REDIRECT' };
  }
  return { cls: 'badge badge-danger', label: 'FAIL' };
}

/**
 * Displays the HTTP response status, timing, payload size, headers, and formatted body.
 */
export default function ResponseViewer({ response, loading, error }) {
  const [activeTab, setActiveTab] = useState('body');

  if (loading) {
    return (
      <div className="card">
        <div className="loading-state">Sending request (10s timeout)...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card">
        <div className="alert alert-error" style={{ marginBottom: 0 }}>
          <strong>FAIL — Request Error:</strong> {error}
        </div>
      </div>
    );
  }

  if (!response) {
    return (
      <div className="empty-state">
        <strong>No response yet</strong>
        <p style={{ marginBottom: 0 }}>
          Enter a URL and click <strong>Send</strong> to inspect status, time, size, headers, and body.
        </p>
      </div>
    );
  }

  const headerEntries = Object.entries(response.headers || {});
  const formattedBody = response.isJson
    ? JSON.stringify(response.bodyJson, null, 2)
    : response.bodyText || '(Empty response body)';
  const statusInfo = getStatusBadge(response.status);

  return (
    <div className="card">
      <div className="response-meta">
        <div className="response-meta-item">
          <span className={statusInfo.cls}>
            {statusInfo.label} · {response.status} {response.statusText}
          </span>
        </div>
        <div className="response-meta-item">
          Time: <strong>{response.timeMs} ms</strong>
        </div>
        <div className="response-meta-item">
          Size: <strong>{formatBytes(response.sizeBytes)}</strong>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'body' ? 'active' : ''}`}
          onClick={() => setActiveTab('body')}
        >
          Body {response.isJson ? '(JSON)' : '(Text)'}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'headers' ? 'active' : ''}`}
          onClick={() => setActiveTab('headers')}
        >
          Headers ({headerEntries.length})
        </button>
      </div>

      {activeTab === 'body' ? (
        <pre className="code-block">{formattedBody}</pre>
      ) : headerEntries.length === 0 ? (
        <div className="kv-empty">No response headers returned.</div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Header</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {headerEntries.map(([key, value]) => (
              <tr key={key}>
                <td className="mono">{key}</td>
                <td className="mono">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
