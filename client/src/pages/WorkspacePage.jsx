import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { apiRequest } from '../api/client';
import CollectionsPanel from '../components/CollectionsPanel';
import KeyValueEditor from '../components/KeyValueEditor';
import ResponseViewer from '../components/ResponseViewer';
import TestRunnerPanel from '../components/TestRunnerPanel';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const INTERVAL_OPTIONS = [1, 5, 15];

export default function WorkspacePage() {
  const { collectionsOpen, setCollectionsOpen } = useOutletContext() || {};

  // Collections & saved requests state
  const [collections, setCollections] = useState([]);
  const [collectionsLoading, setCollectionsLoading] = useState(true);
  const [collectionsError, setCollectionsError] = useState('');

  // Active request builder state
  const [activeRequestId, setActiveRequestId] = useState(null);
  const [requestName, setRequestName] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState('');
  const [method, setMethod] = useState('GET');
  const [url, setUrl] = useState('https://jsonplaceholder.typicode.com/posts/1');
  const [queryParams, setQueryParams] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [bearerToken, setBearerToken] = useState('');
  const [body, setBody] = useState('');

  // 4-stage workflow view: 'send' | 'test' | 'document' | 'monitor'
  const [activeStage, setActiveStage] = useState('send');
  const [activeTab, setActiveTab] = useState('params');
  const [bodyError, setBodyError] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  const [sending, setSending] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [response, setResponse] = useState(null);

  // Stage status metadata for the current request
  const [testsMeta, setTestsMeta] = useState({ count: 0, summary: null });
  const [docData, setDocData] = useState(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState('');

  const [monitors, setMonitors] = useState([]);
  const [monitorsLoading, setMonitorsLoading] = useState(false);
  const [monitorError, setMonitorError] = useState('');
  const [monitorInterval, setMonitorInterval] = useState(5);
  const [creatingMonitor, setCreatingMonitor] = useState(false);

  async function loadCollections() {
    setCollectionsLoading(true);
    setCollectionsError('');
    try {
      const data = await apiRequest('/api/collections');
      setCollections(data.collections);
      if (data.collections.length > 0 && !selectedCollectionId) {
        setSelectedCollectionId(String(data.collections[0].id));
      }
    } catch (err) {
      setCollectionsError(err.message);
    } finally {
      setCollectionsLoading(false);
    }
  }

  async function loadMonitors() {
    setMonitorsLoading(true);
    setMonitorError('');
    try {
      const data = await apiRequest('/api/monitors');
      setMonitors(data.monitors || []);
    } catch (err) {
      setMonitorError(err.message);
    } finally {
      setMonitorsLoading(false);
    }
  }

  useEffect(() => {
    loadCollections();
    loadMonitors();
  }, []);

  // Load test count when switching active saved request
  useEffect(() => {
    if (!activeRequestId) {
      setTestsMeta({ count: 0, summary: null });
      return;
    }
    apiRequest(`/api/tests?requestId=${activeRequestId}`)
      .then((data) => {
        setTestsMeta({ count: (data.tests || []).length, summary: null });
      })
      .catch(() => {
        setTestsMeta({ count: 0, summary: null });
      });
  }, [activeRequestId]);

  // Load sanitized docs when opening Document stage
  useEffect(() => {
    if (activeStage !== 'document' || !selectedCollectionId) {
      return;
    }
    setDocLoading(true);
    setDocError('');
    apiRequest(`/api/docs/${selectedCollectionId}`)
      .then((data) => setDocData(data))
      .catch((err) => {
        setDocData(null);
        setDocError(err.message);
      })
      .finally(() => setDocLoading(false));
  }, [activeStage, selectedCollectionId, response]);

  function resetToNewRequest() {
    setActiveRequestId(null);
    setRequestName('');
    setMethod('GET');
    setUrl('');
    setQueryParams([]);
    setHeaders([]);
    setBearerToken('');
    setBody('');
    setBodyError('');
    setRequestError('');
    setResponse(null);
    setSaveMessage('');
    setSaveError('');
    setTestsMeta({ count: 0, summary: null });
    setActiveStage('send');
  }

  function handleSelectRequest(reqItem) {
    setActiveRequestId(reqItem.id);
    setRequestName(reqItem.name);
    setSelectedCollectionId(String(reqItem.collectionId));
    setMethod(reqItem.method);
    setUrl(reqItem.url);
    setQueryParams(reqItem.queryParams || []);
    setHeaders(reqItem.headers || []);
    setBearerToken(reqItem.bearerToken || '');
    setBody(reqItem.body || '');
    setResponse(reqItem.lastResponse || null);
    setBodyError('');
    setRequestError('');
    setSaveMessage('');
    setSaveError('');
    if (setCollectionsOpen) {
      setCollectionsOpen(false);
    }
  }

  async function handleCreateCollection(name) {
    setCollectionsError('');
    try {
      const data = await apiRequest('/api/collections', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      setCollections((prev) => [...prev, data.collection]);
      if (!selectedCollectionId) {
        setSelectedCollectionId(String(data.collection.id));
      }
      return true;
    } catch (err) {
      setCollectionsError(err.message);
      return false;
    }
  }

  async function handleRenameCollection(id, name) {
    setCollectionsError('');
    try {
      const data = await apiRequest(`/api/collections/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
      });
      setCollections((prev) =>
        prev.map((c) => (c.id === id ? { ...c, name: data.collection.name } : c))
      );
      return true;
    } catch (err) {
      setCollectionsError(err.message);
      return false;
    }
  }

  async function handleDeleteCollection(id) {
    setCollectionsError('');
    try {
      await apiRequest(`/api/collections/${id}`, { method: 'DELETE' });
      const deletedCol = collections.find((c) => c.id === id);
      const containedActive = deletedCol?.requests.some((r) => r.id === activeRequestId);

      const remaining = collections.filter((c) => c.id !== id);
      setCollections(remaining);

      if (String(id) === selectedCollectionId) {
        setSelectedCollectionId(remaining.length > 0 ? String(remaining[0].id) : '');
      }
      if (containedActive) {
        resetToNewRequest();
      }
      loadMonitors();
    } catch (err) {
      setCollectionsError(err.message);
    }
  }

  async function handleDeleteRequest(requestId) {
    setCollectionsError('');
    try {
      await apiRequest(`/api/requests/${requestId}`, { method: 'DELETE' });
      setCollections((prev) =>
        prev.map((c) => ({
          ...c,
          requests: c.requests.filter((r) => r.id !== requestId),
        }))
      );
      if (activeRequestId === requestId) {
        resetToNewRequest();
      }
      loadMonitors();
    } catch (err) {
      setCollectionsError(err.message);
    }
  }

  function validateJsonBody(raw) {
    if (method === 'GET' || !raw.trim()) {
      setBodyError('');
      return true;
    }
    try {
      JSON.parse(raw);
      setBodyError('');
      return true;
    } catch (err) {
      setBodyError(`Invalid JSON: ${err.message}`);
      return false;
    }
  }

  function handleFormatJson() {
    if (!body.trim()) {
      setBodyError('');
      return;
    }
    try {
      const parsed = JSON.parse(body);
      setBody(JSON.stringify(parsed, null, 2));
      setBodyError('');
    } catch (err) {
      setBodyError(`Invalid JSON: ${err.message}`);
    }
  }

  async function handleSaveRequest() {
    setSaveMessage('');
    setSaveError('');

    if (!selectedCollectionId) {
      setSaveError('Create or select a collection first.');
      return;
    }
    if (!requestName.trim()) {
      setSaveError('Enter a request name before saving.');
      return;
    }
    if (!url.trim()) {
      setSaveError('Enter a request URL before saving.');
      return;
    }
    if (!validateJsonBody(body)) {
      setActiveStage('send');
      setActiveTab('body');
      setSaveError('Fix invalid JSON in the request body before saving.');
      return;
    }

    const payload = {
      collectionId: selectedCollectionId,
      name: requestName.trim(),
      method,
      url: url.trim(),
      queryParams,
      headers,
      bearerToken,
      body,
      lastResponse: response,
    };

    setSaving(true);
    try {
      if (activeRequestId) {
        const data = await apiRequest(`/api/requests/${activeRequestId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        const updatedReq = data.request;
        setCollections((prev) =>
          prev.map((c) => {
            const withoutOld = c.requests.filter((r) => r.id !== updatedReq.id);
            if (c.id === updatedReq.collectionId) {
              return { ...c, requests: [updatedReq, ...withoutOld] };
            }
            return { ...c, requests: withoutOld };
          })
        );
        setSaveMessage('Request updated.');
      } else {
        const data = await apiRequest('/api/requests', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const savedReq = data.request;
        setActiveRequestId(savedReq.id);
        setCollections((prev) =>
          prev.map((c) =>
            c.id === savedReq.collectionId
              ? { ...c, requests: [savedReq, ...c.requests] }
              : c
          )
        );
        setSaveMessage('Request saved to collection.');
      }
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    setRequestError('');
    setSaveMessage('');
    setSaveError('');
    setActiveStage('send');

    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setRequestError('Please enter a request URL.');
      return;
    }

    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setRequestError('URL must start with http:// or https://.');
        return;
      }
    } catch {
      setRequestError('Invalid URL. Include http:// or https://.');
      return;
    }

    if (!validateJsonBody(body)) {
      setActiveTab('body');
      setRequestError('Fix the invalid JSON in the request body before sending.');
      return;
    }

    setSending(true);
    try {
      const data = await apiRequest('/api/proxy/send', {
        method: 'POST',
        body: JSON.stringify({
          method,
          url: trimmedUrl,
          queryParams,
          headers,
          bearerToken,
          body,
          requestId: activeRequestId,
        }),
      });
      setResponse(data);

      if (activeRequestId) {
        setCollections((prev) =>
          prev.map((c) => ({
            ...c,
            requests: c.requests.map((r) =>
              r.id === activeRequestId ? { ...r, lastResponse: data } : r
            ),
          }))
        );
      }
    } catch (err) {
      setResponse(null);
      setRequestError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleCreateMonitor(e) {
    e.preventDefault();
    if (!activeRequestId) return;
    setMonitorError('');
    setCreatingMonitor(true);
    try {
      const data = await apiRequest('/api/monitors', {
        method: 'POST',
        body: JSON.stringify({
          requestId: activeRequestId,
          intervalMinutes: Number(monitorInterval),
        }),
      });
      setMonitors((prev) => [data.monitor, ...prev]);
    } catch (err) {
      setMonitorError(err.message);
    } finally {
      setCreatingMonitor(false);
    }
  }

  async function handleToggleMonitor(monitorId) {
    setMonitorError('');
    try {
      const data = await apiRequest(`/api/monitors/${monitorId}/toggle`, {
        method: 'PATCH',
      });
      setMonitors((prev) => prev.map((m) => (m.id === monitorId ? data.monitor : m)));
    } catch (err) {
      setMonitorError(err.message);
    }
  }

  async function handleDeleteMonitor(monitorId) {
    if (!window.confirm('Delete this monitor and its history?')) return;
    setMonitorError('');
    try {
      await apiRequest(`/api/monitors/${monitorId}`, { method: 'DELETE' });
      setMonitors((prev) => prev.filter((m) => m.id !== monitorId));
    } catch (err) {
      setMonitorError(err.message);
    }
  }

  const enabledParamsCount = queryParams.filter((p) => p.enabled !== false && p.key.trim()).length;
  const enabledHeadersCount = headers.filter((h) => h.enabled !== false && h.key.trim()).length;
  const activeMonitor = activeRequestId
    ? monitors.find((m) => m.requestId === activeRequestId) || null
    : null;

  // Stage status summaries
  let sendStatus = { text: 'Not sent yet', tone: '' };
  if (sending) {
    sendStatus = { text: 'Sending...', tone: '' };
  } else if (requestError) {
    sendStatus = { text: 'Failed · Error', tone: 'status-fail' };
  } else if (response) {
    const ok = response.status >= 200 && response.status < 400;
    sendStatus = {
      text: `${ok ? 'Passed' : 'Failed'} · ${response.status} (${response.timeMs} ms)`,
      tone: ok ? 'status-pass' : 'status-fail',
    };
  }

  let testStatus = { text: 'Save request first', tone: '' };
  if (activeRequestId) {
    if (testsMeta.summary) {
      const allPass = testsMeta.summary.failed === 0;
      testStatus = {
        text: `${testsMeta.summary.passed} of ${testsMeta.summary.total} passed`,
        tone: allPass ? 'status-pass' : 'status-fail',
      };
    } else if (testsMeta.count > 0) {
      testStatus = { text: `${testsMeta.count} saved`, tone: '' };
    } else {
      testStatus = { text: 'No tests', tone: '' };
    }
  }

  let docStatus = { text: 'Save request first', tone: '' };
  if (activeRequestId) {
    docStatus = response
      ? { text: 'Ready · Example saved', tone: 'status-pass' }
      : { text: 'Draft · No example yet', tone: '' };
  }

  let monitorStatus = { text: 'Save request first', tone: '' };
  if (activeRequestId) {
    if (activeMonitor) {
      const stateLabel = activeMonitor.isActive ? 'Active' : 'Paused';
      if (activeMonitor.uptimePercent !== null) {
        const upOk = activeMonitor.uptimePercent >= 90;
        monitorStatus = {
          text: `${stateLabel} · ${activeMonitor.uptimePercent}% up`,
          tone: upOk ? 'status-pass' : 'status-fail',
        };
      } else {
        monitorStatus = {
          text: `${stateLabel} · Every ${activeMonitor.intervalMinutes}m`,
          tone: activeMonitor.isActive ? 'status-pass' : '',
        };
      }
    } else {
      monitorStatus = { text: 'Not monitored', tone: '' };
    }
  }

  const activeEndpointDoc =
    docData?.endpoints?.find((ep) => ep.id === activeRequestId) || null;

  return (
    <div className="stack-lg">
      {collectionsOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setCollectionsOpen?.(false)}
          role="presentation"
        >
          <div
            className="drawer-panel"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Collections"
          >
            <CollectionsPanel
              collections={collections}
              loading={collectionsLoading}
              error={collectionsError}
              activeRequestId={activeRequestId}
              onCreateCollection={handleCreateCollection}
              onRenameCollection={handleRenameCollection}
              onDeleteCollection={handleDeleteCollection}
              onSelectRequest={handleSelectRequest}
              onDeleteRequest={handleDeleteRequest}
              onClose={() => setCollectionsOpen?.(false)}
            />
          </div>
        </div>
      )}

      {/* Large Top Request Bar */}
      <form className="card command-card" onSubmit={handleSend}>
        <div className="save-strip">
          <input
            type="text"
            className="input"
            value={requestName}
            onChange={(e) => setRequestName(e.target.value)}
            placeholder="Request name (e.g. Get Post #1)"
            aria-label="Request name"
          />

          <select
            className="select"
            value={selectedCollectionId}
            onChange={(e) => setSelectedCollectionId(e.target.value)}
            aria-label="Target collection"
          >
            {collections.length === 0 ? (
              <option value="">No collections yet</option>
            ) : (
              collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            className="btn"
            onClick={handleSaveRequest}
            disabled={saving || collections.length === 0}
          >
            {saving ? 'Saving...' : activeRequestId ? 'Update' : 'Save'}
          </button>

          <button type="button" className="btn" onClick={resetToNewRequest}>
            New
          </button>
        </div>

        {saveError && <div className="alert alert-error">{saveError}</div>}
        {saveMessage && <div className="alert alert-success">{saveMessage}</div>}

        <div className="command-bar">
          <select
            className="select command-method"
            value={method}
            onChange={(e) => {
              const nextMethod = e.target.value;
              setMethod(nextMethod);
              if (nextMethod === 'GET') {
                setBodyError('');
              }
            }}
            aria-label="HTTP Method"
          >
            {HTTP_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <input
            type="text"
            className="input command-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://api.example.com/resource"
            aria-label="Request URL"
          />

          <button type="submit" className="btn btn-primary command-send" disabled={sending}>
            {sending ? 'Sending...' : 'Send'}
          </button>
        </div>
      </form>

      {/* Four-Stage Progress Line */}
      <nav className="stages-bar" aria-label="Request workflow stages">
        <button
          type="button"
          className={`stage-btn ${activeStage === 'send' ? 'active' : ''}`}
          onClick={() => setActiveStage('send')}
          aria-current={activeStage === 'send' ? 'step' : undefined}
        >
          <span className="stage-head">
            <span className="stage-num">1</span>
            <span className="stage-title">Send</span>
          </span>
          <span className={`stage-status ${sendStatus.tone}`}>{sendStatus.text}</span>
        </button>

        <button
          type="button"
          className={`stage-btn ${activeStage === 'test' ? 'active' : ''}`}
          onClick={() => setActiveStage('test')}
          aria-current={activeStage === 'test' ? 'step' : undefined}
        >
          <span className="stage-head">
            <span className="stage-num">2</span>
            <span className="stage-title">Test</span>
          </span>
          <span className={`stage-status ${testStatus.tone}`}>{testStatus.text}</span>
        </button>

        <button
          type="button"
          className={`stage-btn ${activeStage === 'document' ? 'active' : ''}`}
          onClick={() => setActiveStage('document')}
          aria-current={activeStage === 'document' ? 'step' : undefined}
        >
          <span className="stage-head">
            <span className="stage-num">3</span>
            <span className="stage-title">Document</span>
          </span>
          <span className={`stage-status ${docStatus.tone}`}>{docStatus.text}</span>
        </button>

        <button
          type="button"
          className={`stage-btn ${activeStage === 'monitor' ? 'active' : ''}`}
          onClick={() => setActiveStage('monitor')}
          aria-current={activeStage === 'monitor' ? 'step' : undefined}
        >
          <span className="stage-head">
            <span className="stage-num">4</span>
            <span className="stage-title">Monitor</span>
          </span>
          <span className={`stage-status ${monitorStatus.tone}`}>{monitorStatus.text}</span>
        </button>
      </nav>

      {/* Stage 1: Send (Request Left, Response Right) */}
      {activeStage === 'send' && (
        <div className="send-split">
          <div className="card">
            <div className="tabs">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'params' ? 'active' : ''}`}
                onClick={() => setActiveTab('params')}
              >
                Query Params {enabledParamsCount > 0 ? `(${enabledParamsCount})` : ''}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'headers' ? 'active' : ''}`}
                onClick={() => setActiveTab('headers')}
              >
                Headers {enabledHeadersCount > 0 ? `(${enabledHeadersCount})` : ''}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'auth' ? 'active' : ''}`}
                onClick={() => setActiveTab('auth')}
              >
                Bearer Token {bearerToken.trim() ? '•' : ''}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'body' ? 'active' : ''}`}
                onClick={() => setActiveTab('body')}
              >
                Body (JSON)
              </button>
            </div>

            {activeTab === 'params' && (
              <KeyValueEditor
                items={queryParams}
                onChange={setQueryParams}
                keyPlaceholder="Query key (e.g. page)"
                valuePlaceholder="Value (e.g. 1)"
              />
            )}

            {activeTab === 'headers' && (
              <KeyValueEditor
                items={headers}
                onChange={setHeaders}
                keyPlaceholder="Header name (e.g. Accept)"
                valuePlaceholder="Value (e.g. application/json)"
              />
            )}

            {activeTab === 'auth' && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="bearer-token">Bearer Token</label>
                <input
                  id="bearer-token"
                  type="text"
                  className="input mono"
                  value={bearerToken}
                  onChange={(e) => setBearerToken(e.target.value)}
                  placeholder="Paste token (sent as Authorization: Bearer <token>)"
                />
              </div>
            )}

            {activeTab === 'body' && (
              <div>
                <div className="body-toolbar">
                  <span className="helper-text">
                    {method === 'GET'
                      ? 'GET requests do not send a JSON body.'
                      : 'Enter valid JSON payload for POST, PUT, PATCH, or DELETE.'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={handleFormatJson}
                    disabled={method === 'GET'}
                  >
                    Format JSON
                  </button>
                </div>

                {bodyError && <div className="alert alert-error">{bodyError}</div>}

                <textarea
                  className="textarea textarea-code"
                  value={body}
                  onChange={(e) => {
                    setBody(e.target.value);
                    if (bodyError) {
                      validateJsonBody(e.target.value);
                    }
                  }}
                  onBlur={() => validateJsonBody(body)}
                  placeholder={'{\n  "title": "Hello APIForge"\n}'}
                  disabled={method === 'GET'}
                />
              </div>
            )}
          </div>

          <ResponseViewer response={response} loading={sending} error={requestError} />
        </div>
      )}

      {/* Stage 2: Test */}
      {activeStage === 'test' && (
        <TestRunnerPanel
          requestId={activeRequestId}
          lastResponse={response}
          onTestsMetaChange={setTestsMeta}
          onResponseUpdated={(freshResponse) => {
            setResponse(freshResponse);
            if (activeRequestId) {
              setCollections((prev) =>
                prev.map((c) => ({
                  ...c,
                  requests: c.requests.map((r) =>
                    r.id === activeRequestId ? { ...r, lastResponse: freshResponse } : r
                  ),
                }))
              );
            }
          }}
        />
      )}

      {/* Stage 3: Document */}
      {activeStage === 'document' && (
        <div className="stack-lg">
          {!activeRequestId ? (
            <div className="empty-state">
              <strong>Save request first</strong>
              <p style={{ marginBottom: 0 }}>
                Save or select a request from Collections to view its sanitized documentation.
              </p>
            </div>
          ) : docLoading ? (
            <div className="loading-state">Loading sanitized documentation...</div>
          ) : docError ? (
            <div className="alert alert-error">{docError}</div>
          ) : !activeEndpointDoc ? (
            <div className="empty-state">
              Documentation is not available yet for this request.
            </div>
          ) : (
            <section className="card doc-endpoint">
              <div className="page-header-row">
                <div className="doc-endpoint-header">
                  <span className={`method-pill method-${activeEndpointDoc.method.toLowerCase()}`}>
                    {activeEndpointDoc.method}
                  </span>
                  <h2 className="doc-endpoint-title">{activeEndpointDoc.name}</h2>
                </div>

                {selectedCollectionId && (
                  <Link to={`/docs/${selectedCollectionId}`} className="btn btn-small">
                    Open full collection docs
                  </Link>
                )}
              </div>

              <div className="doc-url mono">{activeEndpointDoc.url}</div>

              <div>
                <h3 className="doc-section-title">Headers (tokens hidden)</h3>
                {activeEndpointDoc.headers.length === 0 ? (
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
                      {activeEndpointDoc.headers.map((h, idx) => (
                        <tr key={idx}>
                          <td className="mono">{h.key}</td>
                          <td className="mono">{h.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {activeEndpointDoc.method !== 'GET' && (
                <div>
                  <h3 className="doc-section-title">Request Body (secrets hidden)</h3>
                  {activeEndpointDoc.body ? (
                    <pre className="code-block">{activeEndpointDoc.body}</pre>
                  ) : (
                    <div className="helper-text">Empty body</div>
                  )}
                </div>
              )}

              <div>
                <h3 className="doc-section-title">Saved Example Response</h3>
                {!activeEndpointDoc.exampleResponse ? (
                  <div className="helper-text">
                    No example response saved yet. Send this request in Stage 1 to capture one.
                  </div>
                ) : (
                  <div className="stack-sm">
                    <div className="response-meta" style={{ marginBottom: '4px' }}>
                      <span
                        className={`badge ${
                          activeEndpointDoc.exampleResponse.status >= 200 &&
                          activeEndpointDoc.exampleResponse.status < 300
                            ? 'badge-success'
                            : 'badge-danger'
                        }`}
                      >
                        {activeEndpointDoc.exampleResponse.status >= 200 &&
                        activeEndpointDoc.exampleResponse.status < 300
                          ? 'PASS'
                          : 'FAIL'}{' '}
                        · {activeEndpointDoc.exampleResponse.status}{' '}
                        {activeEndpointDoc.exampleResponse.statusText}
                      </span>
                      <span className="helper-text">
                        Time: {activeEndpointDoc.exampleResponse.timeMs} ms
                      </span>
                    </div>
                    <pre className="code-block">
                      {activeEndpointDoc.exampleResponse.body || '(Empty response body)'}
                    </pre>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Stage 4: Monitor */}
      {activeStage === 'monitor' && (
        <div className="stack-lg">
          {!activeRequestId ? (
            <div className="empty-state">
              <strong>Save request first</strong>
              <p style={{ marginBottom: 0 }}>
                Save or select a request from Collections to schedule uptime monitoring.
              </p>
            </div>
          ) : monitorsLoading ? (
            <div className="loading-state">Loading monitor status...</div>
          ) : (
            <div className="card">
              <div className="page-header-row" style={{ marginBottom: '12px' }}>
                <div>
                  <h2 className="panel-title">Request Monitor</h2>
                  <span className="helper-text">
                    Runs scheduled checks on the server every 1, 5, or 15 minutes.
                  </span>
                </div>

                <div className="tests-actions">
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={loadMonitors}
                    disabled={monitorsLoading}
                  >
                    Refresh
                  </button>
                  <Link to="/monitors" className="btn btn-small">
                    All monitors
                  </Link>
                </div>
              </div>

              {monitorError && <div className="alert alert-error">{monitorError}</div>}

              {!activeMonitor ? (
                <form className="monitor-form" onSubmit={handleCreateMonitor}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="stage-monitor-interval">Interval</label>
                    <select
                      id="stage-monitor-interval"
                      className="select"
                      value={monitorInterval}
                      onChange={(e) => setMonitorInterval(Number(e.target.value))}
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
                    disabled={creatingMonitor}
                  >
                    {creatingMonitor ? 'Starting...' : 'Start Monitor'}
                  </button>
                </form>
              ) : (
                <div>
                  <div className="monitor-card-header">
                    <div className="doc-endpoint-header">
                      <span
                        className={`badge ${
                          activeMonitor.isActive ? 'badge-success' : 'badge-warning'
                        }`}
                      >
                        {activeMonitor.isActive
                          ? `ACTIVE · Every ${activeMonitor.intervalMinutes} min`
                          : 'PAUSED'}
                      </span>
                    </div>

                    <div className="tests-actions">
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => handleToggleMonitor(activeMonitor.id)}
                      >
                        {activeMonitor.isActive ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-small btn-danger"
                        onClick={() => handleDeleteMonitor(activeMonitor.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="monitor-metrics">
                    <div className="metric-pill">
                      <span className="helper-text">Uptime</span>
                      <strong>
                        {activeMonitor.uptimePercent !== null
                          ? `${activeMonitor.uptimePercent}%`
                          : '—'}
                      </strong>
                    </div>
                    <div className="metric-pill">
                      <span className="helper-text">Average Time</span>
                      <strong>
                        {activeMonitor.avgTimeMs !== null ? `${activeMonitor.avgTimeMs} ms` : '—'}
                      </strong>
                    </div>
                    <div className="metric-pill">
                      <span className="helper-text">Checks Stored</span>
                      <strong>{activeMonitor.totalChecks}</strong>
                    </div>
                  </div>

                  {activeMonitor.history.length === 0 ? (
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
                        {activeMonitor.history.map((h) => (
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
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
