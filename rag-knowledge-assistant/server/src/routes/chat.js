import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { Conversation } from '../models/Conversation.js';
import { Document } from '../models/Document.js';
import { answerQuestion } from '../services/rag.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();
router.use(requireAuth);

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.userId,
  message: { error: 'You are asking too fast. Please wait a moment.' },
});

const MAX_QUESTION = 2000;

function checkId(id) {
  if (!mongoose.isValidObjectId(id)) throw new AppError(400, 'Invalid id.');
}

// --- Conversations -------------------------------------------------------

router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const list = await Conversation.find({ userId: req.userId })
      .sort({ updatedAt: -1 })
      .limit(50)
      .select('title updatedAt')
      .lean();
    res.json({ conversations: list.map((c) => ({ id: c._id, title: c.title, updatedAt: c.updatedAt })) });
  }),
);

router.get(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    checkId(req.params.id);
    const convo = await Conversation.findOne({ _id: req.params.id, userId: req.userId }).lean();
    if (!convo) throw new AppError(404, 'Conversation not found.');
    res.json({ conversation: { id: convo._id, title: convo.title, messages: convo.messages } });
  }),
);

router.delete(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    checkId(req.params.id);
    const result = await Conversation.deleteOne({ _id: req.params.id, userId: req.userId });
    if (!result.deletedCount) throw new AppError(404, 'Conversation not found.');
    res.json({ ok: true });
  }),
);

// --- Ask a question ------------------------------------------------------

router.post(
  '/',
  chatLimiter,
  asyncHandler(async (req, res) => {
    const question = String(req.body.question ?? '').trim();
    if (!question) throw new AppError(400, 'Type a question first.');
    if (question.length > MAX_QUESTION) {
      throw new AppError(400, `Questions are limited to ${MAX_QUESTION} characters.`);
    }

    // Optional: restrict the search to specific documents (only ones this user owns).
    let documentIds;
    if (Array.isArray(req.body.documentIds) && req.body.documentIds.length) {
      const requested = req.body.documentIds.filter((id) => mongoose.isValidObjectId(id)).slice(0, 50);
      const owned = await Document.find({ _id: { $in: requested }, userId: req.userId, status: 'ready' })
        .select('_id')
        .lean();
      documentIds = owned.map((d) => d._id);
      if (!documentIds.length) throw new AppError(400, 'None of the selected documents are available.');
    }

    let convo = null;
    if (req.body.conversationId) {
      checkId(req.body.conversationId);
      convo = await Conversation.findOne({ _id: req.body.conversationId, userId: req.userId });
      if (!convo) throw new AppError(404, 'Conversation not found.');
    } else {
      convo = new Conversation({
        userId: req.userId,
        title: question.length > 60 ? `${question.slice(0, 57)}…` : question,
      });
    }

    const history = convo.messages.map((m) => ({ role: m.role, content: m.content }));
    const result = await answerQuestion({ userId: req.userId, question, history, documentIds });

    convo.messages.push({ role: 'user', content: question });
    convo.messages.push({
      role: 'assistant',
      content: result.answer,
      sources: result.sources,
      mode: result.mode,
    });
    await convo.save();

    res.json({
      conversationId: convo._id,
      title: convo.title,
      message: { role: 'assistant', content: result.answer, sources: result.sources, mode: result.mode },
    });
  }),
);

export default router;
