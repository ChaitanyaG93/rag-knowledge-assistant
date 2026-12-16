import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from './api.js';
import AuthForm from './components/AuthForm.jsx';
import Chat from './components/Chat.jsx';
import DocumentPanel from './components/DocumentPanel.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(getToken()));
  const [documents, setDocuments] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [health, setHealth] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setDocuments([]);
    setConversations([]);
    setConversationId(null);
    setSelected(new Set());
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, [logout]);

  // Restore the session on page load.
  useEffect(() => {
    if (!getToken()) return;
    api
      .me()
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setChecking(false));
  }, []);

  const refreshDocuments = useCallback(async () => {
    try {
      const d = await api.listDocuments();
      setDocuments(d.documents);
      // Forget selections for documents that no longer exist.
      setSelected((prev) => new Set([...prev].filter((id) => d.documents.some((x) => x.id === id))));
    } catch {
      /* the next poll will retry */
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations((await api.listConversations()).conversations);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshDocuments();
    refreshConversations();
    api.health().then(setHealth).catch(() => {});
  }, [user, refreshDocuments, refreshConversations]);

  // While any document is still processing, poll until it finishes.
  const anyProcessing = documents.some((d) => d.status === 'processing');
  useEffect(() => {
    if (!anyProcessing) return;
    const t = setInterval(refreshDocuments, 2000);
    return () => clearInterval(t);
  }, [anyProcessing, refreshDocuments]);

  function onAuthed({ token, user: u }) {
    setToken(token);
    setUser(u);
  }

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function removeConversation(id) {
    if (!window.confirm('Delete this conversation?')) return;
    try {
      await api.deleteConversation(id);
      if (id === conversationId) setConversationId(null);
      refreshConversations();
    } catch {
      /* ignore */
    }
  }

  if (checking) return <p className="muted center pad">Loading…</p>;
  if (!user) return <AuthForm onAuthed={onAuthed} />;

  const readyDocs = documents.filter((d) => d.status === 'ready');
  const aiOff = health && String(health.ai).startsWith('off');

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn menu-btn" aria-label="Toggle sidebar" onClick={() => setMenuOpen((o) => !o)}>
          ☰
        </button>
        <strong>Knowledge Assistant</strong>
        <span className="spacer" />
        <span className="muted small hide-sm">{user.name || user.email}</span>
        <button className="btn" onClick={logout}>
          Sign out
        </button>
      </header>

      {aiOff && (
        <div className="banner">
          No AI key is configured on the server, so search runs in keyword mode and answers are plain excerpts. See the README to enable AI answers.
        </div>
      )}

      <div className="layout">
        <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
          <DocumentPanel documents={documents} selected={selected} onToggle={toggle} onChanged={refreshDocuments} />

          <section className="panel">
            <div className="row">
              <h2>Chats</h2>
              <button
                className="btn small-btn"
                onClick={() => {
                  setConversationId(null);
                  setMenuOpen(false);
                }}
              >
                + New
              </button>
            </div>
            {conversations.length === 0 ? (
              <p className="muted small">Your conversations will appear here.</p>
            ) : (
              <ul className="convo-list">
                {conversations.map((c) => (
                  <li key={c.id} className={c.id === conversationId ? 'active' : ''}>
                    <button
                      className="convo-title"
                      title={c.title}
                      onClick={() => {
                        setConversationId(c.id);
                        setMenuOpen(false);
                      }}
                    >
                      {c.title}
                    </button>
                    <button className="icon-btn" aria-label={`Delete ${c.title}`} onClick={() => removeConversation(c.id)}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <Chat
          conversationId={conversationId}
          selectedIds={[...selected]}
          hasDocs={readyDocs.length > 0}
          onConversationChange={(id) => {
            setConversationId(id);
            refreshConversations();
          }}
        />
      </div>
    </div>
  );
}
