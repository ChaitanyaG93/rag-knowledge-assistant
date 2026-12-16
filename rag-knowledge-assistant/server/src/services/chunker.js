/**
 * Splits extracted text into overlapping chunks, keeping page numbers.
 * Pure functions: no config or database imports, so they are easy to test.
 */

function splitSentences(text) {
  // Split after . ! ? । (Devanagari danda) followed by whitespace.
  const parts = text.split(/(?<=[.!?।])\s+/u).map((s) => s.trim());
  return parts.filter(Boolean);
}

/** Break a paragraph that is longer than `size` into pieces no longer than `size`. */
function splitLong(paragraph, size) {
  if (paragraph.length <= size) return [paragraph];
  const pieces = [];
  let current = '';
  for (const sentence of splitSentences(paragraph)) {
    if (sentence.length > size) {
      if (current) {
        pieces.push(current);
        current = '';
      }
      // A single huge "sentence": hard split on word boundaries.
      let rest = sentence;
      while (rest.length > size) {
        let cut = rest.lastIndexOf(' ', size);
        if (cut < size * 0.5) cut = size;
        pieces.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      current = rest;
      continue;
    }
    if (current && current.length + 1 + sentence.length > size) {
      pieces.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

/** Take roughly the last `overlap` characters of `text`, starting at a word boundary. */
function tail(text, overlap) {
  if (overlap <= 0 || text.length <= overlap) return overlap <= 0 ? '' : text;
  const slice = text.slice(text.length - overlap);
  const firstSpace = slice.indexOf(' ');
  return firstSpace === -1 ? slice : slice.slice(firstSpace + 1);
}

export function cleanText(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * @param {{page: number|null, text: string}[]} segments
 * @param {{size?: number, overlap?: number}} options
 * @returns {{page: number|null, text: string}[]}
 */
export function chunkSegments(segments, { size = 900, overlap = 150 } = {}) {
  if (overlap >= size) throw new Error('overlap must be smaller than size');
  const chunks = [];

  for (const segment of segments) {
    const text = cleanText(segment.text || '');
    if (!text) continue;

    const paragraphs = text
      .split(/\n{2,}/)
      .map((p) => p.replace(/\n/g, ' ').trim())
      .filter(Boolean)
      .flatMap((p) => splitLong(p, size));

    let current = '';
    for (const paragraph of paragraphs) {
      if (current && current.length + 2 + paragraph.length > size) {
        chunks.push({ page: segment.page, text: current });
        const carry = tail(current, overlap);
        current = carry ? `${carry}\n\n${paragraph}` : paragraph;
      } else {
        current = current ? `${current}\n\n${paragraph}` : paragraph;
      }
    }
    if (current.trim()) chunks.push({ page: segment.page, text: current.trim() });
  }

  return chunks;
}
