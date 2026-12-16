import { useRef, useState } from 'react';
import { api } from '../api.js';

const fmtSize = (bytes) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function DocumentPanel({ documents, selected, onToggle, onChanged }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  async function uploadFiles(files) {
    setError('');
    setUploading(true);
    for (const file of files) {
      try {
        await api.uploadDocument(file);
      } catch (err) {
        setError(`${file.name}: ${err.message}`);
      }
    }
    setUploading(false);
    onChanged();
  }

  async function remove(doc) {
    if (!window.confirm(`Delete "${doc.filename}"?`)) return;
    try {
      await api.deleteDocument(doc.id);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <h2>Documents</h2>

      <div
        className={`drop ${dragging ? 'drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length) uploadFiles([...e.dataTransfer.files]);
        }}
      >
        <button className="btn" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? 'Uploading…' : 'Upload files'}
        </button>
        <small className="muted">or drop them here · PDF, DOCX, TXT, MD</small>
        <input
          ref={inputRef}
          type="file"
          hidden
          multiple
          accept=".pdf,.txt,.md,.docx"
          onChange={(e) => {
            if (e.target.files.length) uploadFiles([...e.target.files]);
            e.target.value = '';
          }}
        />
      </div>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      {documents.length === 0 ? (
        <p className="muted">No documents yet. Upload one to get started.</p>
      ) : (
        <>
          <p className="muted small">
            {selected.size ? `Searching ${selected.size} selected` : 'Searching all documents'}. Tick boxes to narrow it down.
          </p>
          <ul className="doc-list">
            {documents.map((d) => (
              <li key={d.id}>
                <input
                  type="checkbox"
                  aria-label={`Search only ${d.filename}`}
                  disabled={d.status !== 'ready'}
                  checked={selected.has(d.id)}
                  onChange={() => onToggle(d.id)}
                />
                <div className="doc-info">
                  <span className="doc-name" title={d.filename}>
                    {d.filename}
                  </span>
                  <span className="muted small">
                    {fmtSize(d.size)}
                    {d.status === 'ready' && ` · ${d.chunkCount} passages`}
                    {d.status === 'processing' && ' · processing…'}
                    {d.status === 'failed' && <span className="bad"> · {d.error || 'failed'}</span>}
                  </span>
                </div>
                <button className="icon-btn" aria-label={`Delete ${d.filename}`} onClick={() => remove(d)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
