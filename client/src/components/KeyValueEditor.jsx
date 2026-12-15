/**
 * Reusable key/value row editor for Query Params and Request Headers.
 */
export default function KeyValueEditor({
  items,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
}) {
  function updateRow(index, patch) {
    const next = items.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  }

  function removeRow(index) {
    onChange(items.filter((_, i) => i !== index));
  }

  function addRow() {
    onChange([...items, { key: '', value: '', enabled: true }]);
  }

  return (
    <div className="kv-editor">
      {items.length === 0 ? (
        <div className="kv-empty">No entries added yet.</div>
      ) : (
        <div className="kv-list">
          {items.map((row, index) => (
            <div key={index} className="kv-row">
              <input
                type="checkbox"
                checked={row.enabled !== false}
                onChange={(e) => updateRow(index, { enabled: e.target.checked })}
                title="Enable or disable this entry"
              />
              <input
                type="text"
                className="input"
                value={row.key}
                onChange={(e) => updateRow(index, { key: e.target.value })}
                placeholder={keyPlaceholder}
              />
              <input
                type="text"
                className="input"
                value={row.value}
                onChange={(e) => updateRow(index, { value: e.target.value })}
                placeholder={valuePlaceholder}
              />
              <button
                type="button"
                className="btn btn-small"
                onClick={() => removeRow(index)}
                title="Remove row"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      <button type="button" className="btn btn-small" onClick={addRow}>
        + Add row
      </button>
    </div>
  );
}
