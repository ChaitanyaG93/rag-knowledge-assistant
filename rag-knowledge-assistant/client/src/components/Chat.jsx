import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import Message from './Message.jsx';

const SUGGESTIONS = ['Summarize this document', 'What are the key points?', 'List any important dates or deadlines'];

export default function Chat({ conversationId, selectedIds, hasDocs, onConversationChange }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  // When we create a conversation ourselves, skip reloading it from the server.
  const skipLoadFor = useRef(null);

  useEffect(() => {
    setError('');
    if (!conversationId) {
      setMessages([]);
      return;
    }
    if (skipLoadFor.current === conversationId) {
      skipLoadFor.current = null;
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .getConversation(conversationId)
      .then((d) => !cancelled && setMessages(d.conversation.messages))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy]);

  async function send(text) {
    const question = text.trim();
    if (!question || busy) return;
    setInput('');
    setError('');
    setMessages((m) => [...m, { role: 'user', content: question }]);
    setBusy(true);
    try {
      const data = await api.ask(question, conversationId, selectedIds.length ? selectedIds : undefined);
      setMessages((m) => [...m, data.message]);
      if (!conversationId) {
        skipLoadFor.current = data.conversationId;
      }
      onConversationChange(data.conversationId);
    } catch (err) {
      setError(err.message);
      setInput(question); // give the text back so nothing is lost
      setMessages((m) => m.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="chat">
      <div className="messages" aria-live="polite">
        {loading && <p className="muted center">Loading…</p>}

        {!loading && messages.length === 0 && (
          <div className="empty">
            <h2>Ask your documents anything</h2>
            <p className="muted">
              {hasDocs ? 'Answers are built only from your files and show their sources.' : 'Upload a document on the left first.'}
            </p>
            {hasDocs && (
              <div className="chips">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="chip" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((m, i) => (
          <Message key={i} message={m} />
        ))}
        {busy && (
          <div className="msg bot">
            <div className="bubble typing" aria-label="Thinking">
              <span /> <span /> <span />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder={hasDocs ? 'Ask a question… (Enter to send, Shift+Enter for a new line)' : 'Upload a document to start'}
          rows={2}
          maxLength={2000}
          disabled={!hasDocs}
        />
        <button className="btn primary" disabled={busy || !input.trim() || !hasDocs}>
          Send
        </button>
      </form>
    </section>
  );
}
