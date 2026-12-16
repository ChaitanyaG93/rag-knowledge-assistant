import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunkSegments, cleanText } from '../src/services/chunker.js';

test('cleanText normalizes whitespace and newlines', () => {
  assert.equal(cleanText('a  b\r\n\r\n\r\n\r\nc\u0000'), 'a b\n\nc');
});

test('short text becomes a single chunk and keeps its page', () => {
  const out = chunkSegments([{ page: 3, text: 'Hello world. This is short.' }], { size: 900, overlap: 100 });
  assert.equal(out.length, 1);
  assert.equal(out[0].page, 3);
  assert.match(out[0].text, /Hello world/);
});

test('long text is split, no chunk exceeds the limit by much, and nothing is lost', () => {
  const sentence = 'The quick brown fox jumps over the lazy dog. ';
  const text = sentence.repeat(200);
  const size = 300;
  const out = chunkSegments([{ page: null, text }], { size, overlap: 60 });

  assert.ok(out.length > 5);
  for (const c of out) assert.ok(c.text.length <= size + 60 + 2, `chunk too long: ${c.text.length}`);

  const words = (s) => s.split(/\s+/).filter(Boolean).length;
  const original = words(text);
  const covered = new Set(out.flatMap((c) => c.text.split(/\s+/)));
  assert.ok(covered.has('fox') && covered.has('dog.'));
  assert.ok(out.reduce((n, c) => n + words(c.text), 0) >= original);
});

test('consecutive chunks overlap', () => {
  const paras = Array.from({ length: 30 }, (_, i) => `Paragraph number ${i} has some filler words to take space.`);
  const out = chunkSegments([{ page: 1, text: paras.join('\n\n') }], { size: 250, overlap: 80 });
  assert.ok(out.length > 2);
  for (let i = 1; i < out.length; i++) {
    const prevTail = out[i - 1].text.split(/\s+/).slice(-3).join(' ');
    assert.ok(out[i].text.includes(prevTail), `chunk ${i} does not overlap chunk ${i - 1}`);
  }
});

test('a single huge word-less run is hard-split instead of looping forever', () => {
  const out = chunkSegments([{ page: null, text: 'x'.repeat(5000) }], { size: 500, overlap: 50 });
  assert.ok(out.length >= 10);
});

test('empty and whitespace-only input yields no chunks', () => {
  assert.deepEqual(chunkSegments([{ page: 1, text: '   \n\n ' }, { page: 2, text: '' }]), []);
});

test('Devanagari text is chunked', () => {
  const text = 'हे एक वाक्य आहे. '.repeat(100);
  const out = chunkSegments([{ page: null, text }], { size: 200, overlap: 40 });
  assert.ok(out.length > 3);
});

test('overlap >= size is rejected', () => {
  assert.throws(() => chunkSegments([{ page: 1, text: 'a' }], { size: 100, overlap: 100 }));
});
