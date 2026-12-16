import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name} (see server/.env.example)`);
  }
  return value;
}

function num(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`Environment variable ${name} must be a number`);
  return n;
}

const provider = (process.env.LLM_PROVIDER || 'gemini').toLowerCase();
if (!['gemini', 'openai'].includes(provider)) {
  throw new Error('LLM_PROVIDER must be "gemini" or "openai"');
}

const geminiKey = process.env.GEMINI_API_KEY || '';
const openaiKey = process.env.OPENAI_API_KEY || '';

export const config = {
  port: num('PORT', 5000),
  mongoUri: required('MONGODB_URI'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  maxUploadMb: num('MAX_UPLOAD_MB', 10),
  isProd: process.env.NODE_ENV === 'production',

  llm: {
    provider,
    // AI answers are on only when the key for the chosen provider is present.
    enabled: provider === 'gemini' ? Boolean(geminiKey) : Boolean(openaiKey),
    gemini: {
      key: geminiKey,
      chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-2.5-flash',
      embedModel: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001',
      embedDims: 768,
    },
    openai: {
      key: openaiKey,
      chatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
      embedModel: process.env.OPENAI_EMBED_MODEL || 'text-embedding-3-small',
    },
  },

  rag: {
    chunkSize: num('CHUNK_SIZE', 900),
    chunkOverlap: num('CHUNK_OVERLAP', 150),
    topK: num('TOP_K', 5),
    minScore: num('MIN_SCORE', 0.35),
    historyTurns: 6,
  },
};
