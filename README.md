# RAG Knowledge Assistant

Upload your documents (PDF, DOCX, TXT, Markdown) and ask questions in plain language.
Answers are built **only from your files** and show the exact passages and page numbers they came from.

**Stack:** React (Vite) · Node.js + Express · MongoDB · Gemini or OpenAI (embeddings + chat)

## Features

- Sign up / sign in (JWT, bcrypt). Each user can only ever see their own documents and chats.
- Upload PDF, DOCX, TXT, MD. Text is extracted, split into overlapping chunks, embedded and stored.
- Ask questions in a chat. Retrieval picks the most relevant passages, the model answers from them with `[1] [2]` citations.
- "Show sources" under every answer: file name, page number, match score and the quoted passage.
- Says so when the documents don't contain the answer instead of making something up.
- Follow-up questions work (recent chat history is used).
- Restrict a question to selected documents.
- Saved conversations.
- Works without any AI key too: falls back to keyword (BM25) search and shows the best passages.
- Dark mode, mobile layout, keyboard accessible.

## How it works

```
Upload ──► extract text (per page) ──► chunk (~900 chars, 150 overlap) ──► embed ──► MongoDB
Ask    ──► embed question ──► cosine similarity vs. your chunks ──► top 5 above a threshold
       ──► prompt = numbered passages + question ──► LLM answers with citations ──► UI shows sources
```

The code for each step lives in `server/src/services/`:

`extract.js` · `chunker.js` · `llm.js` (embeddings + chat) · `retrieval.js` (vector + BM25 ranking) · `rag.js` (pipeline).
## Architecture

```
Browser                                Supabase
───────                                ────────
PDF/notice ──► extract text ─┐
 (OCR fallback)              ├─► chunk ──► embed (MiniLM-L6) ──► documents + passages
                             │                                     │
Question ──► embed ──────────┴────────────► match_passages() ◄─────┘
                                              │
                            top passages ──► grounded answer + numbered citations
```

- Embeddings are computed locally; no text or keys leave the browser except the resulting vectors, which are stored in Supabase.
- Retrieval runs through a Postgres function (`match_passages`) using pgvector cosine distance with an IVFFlat index.
- Row Level Security is enabled on every table; the app is single-tenant (no sign-in), so policies allow shared access via the anon key.

## Quick start

You need **Node 20+** and a MongoDB (local Docker or a free MongoDB Atlas cluster).

```bash
# 1. Install everything
npm run install:all

# 2. Start MongoDB locally (skip if you use Atlas)
npm run db

# 3. Configure
cp server/.env.example server/.env
#    edit server/.env: set JWT_SECRET, and GEMINI_API_KEY (free key: https://aistudio.google.com/apikey)

# 4. Run (two terminals)
npm run dev:server     # API on http://localhost:5000
npm run dev:client     # App on http://localhost:5173
```

Open http://localhost:5173, create an account, upload a file, and ask a question.

No API key? Leave `GEMINI_API_KEY` empty: the app still runs in keyword-search mode.

### Using OpenAI instead of Gemini

```
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
```

> Switching provider (or embedding model) after uploading documents changes the vector size.
> Delete and re-upload your documents after switching.

## Production

```bash
npm run build     # builds client/dist
npm start         # Express serves the API and the built React app on one port
```

Set `NODE_ENV=production` and the variables from `server/.env.example` on your host.
This works as a single web service on Render, Railway or Fly.io:

- Build command: `npm run install:all && npm run build`
- Start command: `npm start`
- Env vars: `MONGODB_URI` (Atlas), `JWT_SECRET`, `GEMINI_API_KEY`, `NODE_ENV=production`

## Tests

```bash
npm test
```

Unit tests cover chunking and ranking (vector and BM25).

## API

All routes except `/api/auth/*` and `/api/health` need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | `{name, email, password}` → `{token, user}` |
| POST | `/api/auth/login` | `{email, password}` → `{token, user}` |
| GET | `/api/auth/me` | current user |
| GET | `/api/documents` | list your documents |
| POST | `/api/documents` | upload (`multipart`, field `file`), processed in the background |
| DELETE | `/api/documents/:id` | delete a document and its chunks |
| POST | `/api/chat` | `{question, conversationId?, documentIds?}` → answer + sources |
| GET | `/api/chat/conversations` | list chats |
| GET / DELETE | `/api/chat/conversations/:id` | open / delete a chat |
| GET | `/api/health` | status and whether AI is enabled |

## Security notes

- API keys live only in `server/.env` (git-ignored), never in the browser.
- Every database query is scoped by the signed-in user's id.
- Passwords are hashed with bcrypt; login and chat are rate limited; uploads are size-limited and content-checked.
- Document text is passed to the model as untrusted data, and the prompt tells it to ignore instructions inside documents.
- The JWT is kept in `localStorage` for simplicity. For a hardened deployment, move it to an httpOnly cookie.

## Known limits

- **Scanned PDFs** (images of text) have no extractable text and are rejected. Run OCR first.
- Vector search compares the question against all of a user's chunks in Node. That is fast up to tens of thousands of chunks. Beyond that, move to MongoDB Atlas Vector Search or pgvector.
- Original files are not stored, only extracted text and embeddings.

## Ideas to extend

Streaming answers · re-ranking · OCR for scanned files · Atlas Vector Search · per-document sharing · answer feedback (thumbs up/down) · evaluation set of questions with expected sources.

## License

MIT
