import { config } from '../config.js';
import { AppError } from '../utils/errors.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const OPENAI_BASE = 'https://api.openai.com/v1';
const EMBED_BATCH = 50;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** POST JSON with retries on rate limits / server errors. Never leaks provider details to users. */
async function postJson(url, body, headers, { retries = 3 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err) {
      if (attempt < retries) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      console.error('[llm] network error:', err.message);
      throw new AppError(502, 'Could not reach the AI provider. Please try again.');
    }

    if (res.ok) return res.json();

    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < retries) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }

    const detail = await res.text().catch(() => '');
    console.error(`[llm] provider error ${res.status}:`, detail.slice(0, 500));
    if (res.status === 429) {
      throw new AppError(429, 'The AI provider rate limit was hit. Wait a moment and try again.');
    }
    if (res.status === 401 || res.status === 403) {
      throw new AppError(502, 'The AI provider rejected the API key. Check the server configuration.');
    }
    throw new AppError(502, 'The AI provider returned an error. Please try again.');
  }
}

/**
 * Embed texts. `kind` is "document" when indexing and "query" when searching.
 * @returns {Promise<number[][]>}
 */
export async function embedTexts(texts, kind = 'document') {
  const out = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    const batch = texts.slice(i, i + EMBED_BATCH);
    out.push(...(await embedBatch(batch, kind)));
  }
  return out;
}

async function embedBatch(batch, kind) {
  if (config.llm.provider === 'gemini') {
    const { key, embedModel, embedDims } = config.llm.gemini;
    const taskType = kind === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT';
    const data = await postJson(
      `${GEMINI_BASE}/models/${embedModel}:batchEmbedContents`,
      {
        requests: batch.map((text) => ({
          model: `models/${embedModel}`,
          content: { parts: [{ text }] },
          taskType,
          outputDimensionality: embedDims,
        })),
      },
      { 'x-goog-api-key': key },
    );
    return data.embeddings.map((e) => e.values);
  }

  const { key, embedModel } = config.llm.openai;
  const data = await postJson(
    `${OPENAI_BASE}/embeddings`,
    { model: embedModel, input: batch },
    { Authorization: `Bearer ${key}` },
  );
  return data.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

/**
 * Generate a chat answer.
 * @param {{system: string, messages: {role: 'user'|'assistant', content: string}[]}} input
 * @returns {Promise<string>}
 */
export async function generate({ system, messages }) {
  if (config.llm.provider === 'gemini') {
    const { key, chatModel } = config.llm.gemini;
    const data = await postJson(
      `${GEMINI_BASE}/models/${chatModel}:generateContent`,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: { temperature: 0.2 },
      },
      { 'x-goog-api-key': key },
    );
    const parts = data.candidates?.[0]?.content?.parts;
    const text = parts?.map((p) => p.text || '').join('').trim();
    if (!text) throw new AppError(502, 'The AI provider returned an empty answer. Try rephrasing.');
    return text;
  }

  const { key, chatModel } = config.llm.openai;
  const data = await postJson(
    `${OPENAI_BASE}/chat/completions`,
    {
      model: chatModel,
      temperature: 0.2,
      messages: [{ role: 'system', content: system }, ...messages],
    },
    { Authorization: `Bearer ${key}` },
  );
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new AppError(502, 'The AI provider returned an empty answer. Try rephrasing.');
  return text;
}
