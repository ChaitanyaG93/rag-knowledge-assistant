import { useState } from 'react';

/** Minimal, safe rendering: **bold**, line breaks and bullet lines. No HTML is ever injected. */
function renderInline(text, keyPrefix) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={`${keyPrefix}-${i}`}>{part.slice(2, -2)}</strong>
    ) : (
      part
    ),
  );
}

function RichText({ text }) {
  const lines = text.split('\n');
  const blocks = [];
  let list = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`}>
          {list.map((l, i) => (
            <li key={i}>{renderInline(l, `li-${blocks.length}-${i}`)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  lines.forEach((line, i) => {
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bullet) {
      list.push(bullet[1]);
    } else {
      flush();
      if (line.trim()) blocks.push(<p key={`p-${i}`}>{renderInline(line, `p-${i}`)}</p>);
    }
  });
  flush();
  return <>{blocks}</>;
}

export default function Message({ message }) {
  const [open, setOpen] = useState(false);
  const isUser = message.role === 'user';
  const sources = message.sources || [];
  const cited = sources.filter((s) => s.cited);
  const shown = cited.length ? cited : sources;

  return (
    <div className={`msg ${isUser ? 'user' : 'bot'}`}>
      <div className="bubble">
        <RichText text={message.content} />
      </div>

      {!isUser && shown.length > 0 && (
        <div className="sources">
          <button className="link" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? 'Hide' : 'Show'} sources ({shown.length})
          </button>
          {open && (
            <ol className="source-list">
              {shown.map((s) => (
                <li key={s.n} value={s.n}>
                  <div className="source-head">
                    <strong>{s.filename}</strong>
                    {s.page ? <span className="muted"> · page {s.page}</span> : null}
                    {message.mode === 'vector' && <span className="muted"> · match {Math.round(s.score * 100)}%</span>}
                  </div>
                  <blockquote>{s.text}</blockquote>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
