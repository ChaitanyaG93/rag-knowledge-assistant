/**
 * Ranking helpers: cosine/dot-product vector search and a BM25 keyword fallback.
 * Pure functions with no config or database imports.
 */

export function normalize(vector) {
  let sum = 0;
  for (const x of vector) sum += x * x;
  const norm = Math.sqrt(sum) || 1;
  return vector.map((x) => x / norm);
}

export function dot(a, b) {
  const n = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += a[i] * b[i];
  return sum;
}

/**
 * Rank items (each with a unit-length `embedding`) against a unit-length query vector.
 * Returns the best `k` items whose cosine similarity is at least `minScore`.
 */
export function topKByVector(queryVector, items, { k = 5, minScore = 0 } = {}) {
  return items
    .filter((item) => Array.isArray(item.embedding) && item.embedding.length > 0)
    .map((item) => ({ item, score: dot(queryVector, item.embedding) }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

const STOPWORDS = new Set(
  (
    'a an and are as at be but by for from has have how i if in into is it its of on or such ' +
    'that the their then there these they this to was we were what when where which who why will with you your ' +
    'about can do does did me my our not so than too very'
  ).split(' '),
);

export function tokenize(text) {
  const tokens = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  return tokens.filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * BM25 ranking over items that have a `text` field. Used when no AI provider key is set.
 * Scores are relative (not 0..1). Items with no matching term are dropped.
 */
export function bm25Rank(query, items, { k = 5, k1 = 1.5, b = 0.75 } = {}) {
  const queryTerms = [...new Set(tokenize(query))];
  if (!queryTerms.length || !items.length) return [];

  const docs = items.map((item) => {
    const tokens = tokenize(item.text);
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    return { item, tf, length: tokens.length };
  });

  const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / docs.length || 1;
  const N = docs.length;

  const idf = new Map();
  for (const term of queryTerms) {
    const n = docs.reduce((count, d) => count + (d.tf.has(term) ? 1 : 0), 0);
    idf.set(term, Math.log(1 + (N - n + 0.5) / (n + 0.5)));
  }

  return docs
    .map((d) => {
      let score = 0;
      for (const term of queryTerms) {
        const f = d.tf.get(term) || 0;
        if (!f) continue;
        score += idf.get(term) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avgLength)));
      }
      return { item: d.item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k);
}
