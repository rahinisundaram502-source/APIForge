import { useState } from 'react';

/**
 * Left-hand Collections & Saved Requests panel in the Workspace.
 * Supports creating, renaming, and deleting collections, plus opening and deleting requests.
 */
export default function CollectionsPanel({
  collections,
  loading,
  error,
  activeRequestId,
  onCreateCollection,
  onRenameCollection,
  onDeleteCollection,
  onSelectRequest,
  onDeleteRequest,
  onClose,
}) {
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [collapsedIds, setCollapsedIds] = useState({});

  async function handleCreate(e) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setCreating(true);
    const ok = await onCreateCollection(trimmed);
    setCreating(false);
    if (ok) {
      setNewName('');
    }
  }

  async function handleRenameSubmit(e, collectionId) {
    e.preventDefault();
    const trimmed = editingName.trim();
    if (!trimmed) return;
    const ok = await onRenameCollection(collectionId, trimmed);
    if (ok) {
      setEditingId(null);
      setEditingName('');
    }
  }

  function toggleCollapse(id) {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="stack-sm">
      <div className="drawer-top">
        <h2 className="panel-title">Collections</h2>
        {onClose && (
          <button type="button" className="btn btn-small" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      <form className="inline-form" onSubmit={handleCreate}>
        <input
          type="text"
          className="input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New collection name"
          aria-label="New collection name"
        />
        <button type="submit" className="btn btn-primary btn-small" disabled={creating || !newName.trim()}>
          {creating ? '...' : 'Add'}
        </button>
      </form>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading-state">Loading collections...</div>
      ) : collections.length === 0 ? (
        <div className="empty-state" style={{ padding: '18px' }}>
          No collections yet. Create one above to save requests.
        </div>
      ) : (
        <div className="collections-list">
          {collections.map((col) => {
            const isCollapsed = !!collapsedIds[col.id];
            const isEditing = editingId === col.id;

            return (
              <div key={col.id} className="collection-group">
                {isEditing ? (
                  <form className="inline-form" onSubmit={(e) => handleRenameSubmit(e, col.id)}>
                    <input
                      type="text"
                      className="input"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      autoFocus
                    />
                    <button type="submit" className="btn btn-primary btn-small">
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="collection-header">
                    <button
                      type="button"
                      className="collection-toggle"
                      onClick={() => toggleCollapse(col.id)}
                    >
                      <span>{isCollapsed ? '▸' : '▾'}</span>
                      <span className="collection-name">{col.name}</span>
                      <span className="collection-count">({col.requests.length})</span>
                    </button>

                    <div className="collection-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => {
                          setEditingId(col.id);
                          setEditingName(col.name);
                        }}
                        title="Rename collection"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete collection "${col.name}" and all its saved requests?`
                            )
                          ) {
                            onDeleteCollection(col.id);
                          }
                        }}
                        title="Delete collection"
                      >
                        Del
                      </button>
                    </div>
                  </div>
                )}

                {!isCollapsed && (
                  <div className="collection-requests">
                    {col.requests.length === 0 ? (
                      <div className="kv-empty" style={{ paddingLeft: '12px' }}>
                        No saved requests
                      </div>
                    ) : (
                      col.requests.map((reqItem) => (
                        <div
                          key={reqItem.id}
                          className={`request-row ${
                            activeRequestId === reqItem.id ? 'active' : ''
                          }`}
                        >
                          <button
                            type="button"
                            className="request-select-btn"
                            onClick={() => onSelectRequest(reqItem)}
                          >
                            <span className={`method-pill method-${reqItem.method.toLowerCase()}`}>
                              {reqItem.method}
                            </span>
                            <span className="request-item-name">{reqItem.name}</span>
                          </button>

                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            onClick={() => {
                              if (window.confirm(`Delete request "${reqItem.name}"?`)) {
                                onDeleteRequest(reqItem.id);
                              }
                            }}
                            title="Delete request"
                          >
                            ×
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
