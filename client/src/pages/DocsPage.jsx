import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';

/**
 * Generates one documentation page per collection, hiding tokens and passwords.
 */
export default function DocsPage() {
  const { collectionId } = useParams();
  const navigate = useNavigate();

  const [collections, setCollections] = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  const [selectedId, setSelectedId] = useState(collectionId || '');
  const [docData, setDocData] = useState(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoadingList(true);
    apiRequest('/api/collections')
      .then((data) => {
        setCollections(data.collections);
        if (collectionId) {
          setSelectedId(collectionId);
        } else if (data.collections.length > 0) {
          const firstId = String(data.collections[0].id);
          setSelectedId(firstId);
          navigate(`/docs/${firstId}`, { replace: true });
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    if (collectionId && collectionId !== selectedId) {
      setSelectedId(collectionId);
    }
  }, [collectionId]);

  useEffect(() => {
    if (!selectedId) {
      setDocData(null);
      return;
    }

    setLoadingDoc(true);
    setError('');
    apiRequest(`/api/docs/${selectedId}`)
      .then((data) => setDocData(data))
      .catch((err) => {
        setDocData(null);
        setError(err.message);
      })
      .finally(() => setLoadingDoc(false));
  }, [selectedId]);

  function handleCollectionChange(nextId) {
    setSelectedId(nextId);
    navigate(nextId ? `/docs/${nextId}` : '/docs');
  }

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">API Documentation</h1>
          <p className="page-subtitle">
            One page per collection. Tokens and passwords are automatically hidden.
          </p>
        </div>

        {collections.length > 0 && (
          <div className="docs-selector">
            <label htmlFor="docs-collection-select" className="helper-text">
              Collection:
            </label>
            <select
              id="docs-collection-select"
              className="select"
              value={selectedId}
              onChange={(e) => handleCollectionChange(e.target.value)}
            >
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.requests.length})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loadingList || loadingDoc ? (
        <div className="loading-state">Loading collection documentation...</div>
      ) : collections.length === 0 ? (
        <div className="empty-state">
          <strong>No collections yet</strong>
          <p style={{ marginBottom: 0 }}>
            Create a collection and save requests in Workspace to generate documentation.
          </p>
        </div>
      ) : !docData ? null : docData.endpoints.length === 0 ? (
        <div className="empty-state">
          <strong>{docData.collection.name}</strong>
          <p style={{ marginBottom: 0 }}>
            This collection has no saved requests yet. Save requests in Workspace to document them.
          </p>
        </div>
      ) : (
        <div className="stack-lg">
          <div className="card">
            <h2 style={{ margin: '0 0 4px' }}>{docData.collection.name}</h2>
            <span className="helper-text">
              {docData.endpoints.length} documented endpoint(s)
            </span>
          </div>

          {docData.endpoints.map((ep) => (
            <section key={ep.id} className="card doc-endpoint">
              <div className="doc-endpoint-header">
                <span className={`method-pill method-${ep.method.toLowerCase()}`}>
                  {ep.method}
                </span>
                <h3 className="doc-endpoint-title">{ep.name}</h3>
              </div>

              <div className="doc-url mono">{ep.url}</div>

              <div className="doc-section">
                <h4 className="doc-section-title">Headers</h4>
                {ep.headers.length === 0 ? (
                  <div className="helper-text">None</div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Header</th>
                        <th>Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ep.headers.map((h, idx) => (
                        <tr key={idx}>
                          <td className="mono">{h.key}</td>
                          <td className="mono">{h.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {ep.method !== 'GET' && (
                <div className="doc-section">
                  <h4 className="doc-section-title">Request Body</h4>
                  {ep.body ? (
                    <pre className="code-block">{ep.body}</pre>
                  ) : (
                    <div className="helper-text">Empty body</div>
                  )}
                </div>
              )}

              <div className="doc-section">
                <h4 className="doc-section-title">Saved Example Response</h4>
                {!ep.exampleResponse ? (
                  <div className="helper-text">
                    No example response saved yet. Send this request in Workspace to capture one.
                  </div>
                ) : (
                  <div className="stack-sm">
                    <div className="response-meta" style={{ marginBottom: '6px' }}>
                      <span
                        className={`badge ${
                          ep.exampleResponse.status >= 200 && ep.exampleResponse.status < 300
                            ? 'badge-success'
                            : 'badge-danger'
                        }`}
                      >
                        {ep.exampleResponse.status >= 200 && ep.exampleResponse.status < 300
                          ? 'PASS'
                          : 'FAIL'}{' '}
                        · {ep.exampleResponse.status} {ep.exampleResponse.statusText}
                      </span>
                      <span className="helper-text">
                        Time: {ep.exampleResponse.timeMs} ms
                      </span>
                    </div>
                    <pre className="code-block">
                      {ep.exampleResponse.body || '(Empty response body)'}
                    </pre>
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
