import path from 'node:path';
// Import the library file directly: the package entry point runs a debug routine
// that tries to read a test PDF when loaded as an ES module.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';
import { AppError } from '../utils/errors.js';

export const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.md', '.docx'];

function startsWith(buffer, ascii) {
  return buffer.subarray(0, ascii.length).toString('latin1') === ascii;
}

/** Cheap content check so a renamed file is rejected. */
export function validateFile(filename, buffer) {
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new AppError(400, `Unsupported file type. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`);
  }
  if (!buffer?.length) throw new AppError(400, 'The file is empty.');
  if (ext === '.pdf' && !startsWith(buffer, '%PDF')) {
    throw new AppError(400, 'This file does not look like a valid PDF.');
  }
  if (ext === '.docx' && !startsWith(buffer, 'PK')) {
    throw new AppError(400, 'This file does not look like a valid DOCX.');
  }
  if ((ext === '.txt' || ext === '.md') && buffer.includes(0)) {
    throw new AppError(400, 'This file does not look like a text file.');
  }
  return ext;
}

/**
 * @returns {Promise<{page: number|null, text: string}[]>}
 */
export async function extractSegments(buffer, ext) {
  if (ext === '.pdf') {
    const pages = [];
    // Collect text page by page so each chunk can cite a page number.
    const pagerender = async (pageData) => {
      const content = await pageData.getTextContent({
        normalizeWhitespace: false,
        disableCombineTextItems: false,
      });
      let lastY;
      let text = '';
      for (const item of content.items) {
        if (lastY === item.transform[5] || lastY === undefined) text += item.str;
        else text += `\n${item.str}`;
        lastY = item.transform[5];
      }
      pages.push(text);
      return text;
    };
    await pdfParse(buffer, { pagerender });
    return pages.map((text, i) => ({ page: i + 1, text }));
  }

  if (ext === '.docx') {
    const { value } = await mammoth.extractRawText({ buffer });
    return [{ page: null, text: value }];
  }

  // .txt / .md
  return [{ page: null, text: buffer.toString('utf8') }];
}
