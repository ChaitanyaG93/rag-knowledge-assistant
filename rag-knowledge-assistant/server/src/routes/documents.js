import path from 'node:path';
import { Router } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { Chunk } from '../models/Chunk.js';
import { Document } from '../models/Document.js';
import { validateFile } from '../services/extract.js';
import { processDocument } from '../services/rag.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

// Files are kept in memory only long enough to extract text; the original is not stored.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
});

const MAX_DOCS_PER_USER = 50;

const view = (d) => ({
  id: d._id,
  filename: d.filename,
  size: d.size,
  status: d.status,
  error: d.error,
  chunkCount: d.chunkCount,
  createdAt: d.createdAt,
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const docs = await Document.find({ userId: req.userId }).sort({ createdAt: -1 }).lean();
    res.json({ documents: docs.map(view) });
  }),
);

router.post(
  '/',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError(400, 'Choose a file to upload.');

    // Browsers send non-ASCII filenames as latin1 bytes; restore the UTF-8 name.
    const filename = path
      .basename(Buffer.from(req.file.originalname, 'latin1').toString('utf8'))
      .slice(0, 255);
    const ext = validateFile(filename, req.file.buffer);

    if ((await Document.countDocuments({ userId: req.userId })) >= MAX_DOCS_PER_USER) {
      throw new AppError(400, `You can store up to ${MAX_DOCS_PER_USER} documents. Delete some first.`);
    }

    const doc = await Document.create({
      userId: req.userId,
      filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      status: 'processing',
    });

    // Process in the background so large files don't block the request.
    processDocument(doc, req.file.buffer, ext).catch((err) => console.error('[ingest]', err));

    res.status(202).json({ document: view(doc) });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(400, 'Invalid id.');
    const doc = await Document.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!doc) throw new AppError(404, 'Document not found.');
    await Chunk.deleteMany({ documentId: doc._id, userId: req.userId });
    res.json({ ok: true });
  }),
);

export default router;
