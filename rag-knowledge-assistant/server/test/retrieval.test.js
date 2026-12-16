import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bm25Rank, dot, normalize, tokenize, topKByVector } from '../src/services/retrieval.js';

test('normalize returns a unit vector', () => {
  const v = normalize([3, 4]);
  assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-9);
  assert.deepEqual(normalize([0, 0]), [0, 0]);
});

test('topKByVector ranks by similarity, applies minScore and k', () => {
  const items = [
    { id: 'a', embedding: normalize([1, 0]) },
    { id: 'b', embedding: normalize([1, 1]) },
    { id: 'c', embedding: normalize([0, 1]) },
    { id: 'no-vector' },
  ];
  const q = normalize([1, 0.1]);
  const all = topKByVector(q, items, { k: 10, minScore: -1 });
  assert.deepEqual(all.map((r) => r.item.id), ['a', 'b', 'c']);

  const filtered = topKByVector(q, items, { k: 10, minScore: 0.9 });
  assert.deepEqual(filtered.map((r) => r.item.id), ['a']);

  assert.equal(topKByVector(q, items, { k: 1 }).length, 1);
  assert.ok(dot([1, 2], [3, 4]) === 11);
});

test('tokenize lowercases, drops stopwords and keeps unicode words', () => {
  assert.deepEqual(tokenize('What is the Refund Policy?'), ['refund', 'policy']);
  assert.ok(tokenize('पुणे विद्यापीठ').length === 2);
});

test('bm25Rank puts the passage that contains the query terms first', () => {
  const items = [
    { id: 1, text: 'Our office is open Monday to Friday from nine to five.' },
    { id: 2, text: 'Refunds are issued within 14 days of a returned purchase. The refund policy applies to all items.' },
    { id: 3, text: 'Shipping takes three to five business days.' },
  ];
  const ranked = bm25Rank('what is the refund policy', items, { k: 3 });
  assert.equal(ranked[0].item.id, 2);
  assert.ok(ranked.every((r) => r.score > 0));
});

test('bm25Rank returns nothing when no term matches or the query is empty', () => {
  const items = [{ text: 'apples and oranges' }];
  assert.deepEqual(bm25Rank('quantum chromodynamics', items), []);
  assert.deepEqual(bm25Rank('the a of', items), []);
  assert.deepEqual(bm25Rank('apples', []), []);
});
