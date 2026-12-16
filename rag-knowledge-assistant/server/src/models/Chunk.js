import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true },
  index: { type: Number, required: true },
  page: { type: Number, default: null },
  text: { type: String, required: true },
  // Unit-length vector, so a dot product equals cosine similarity.
  // Not selected by default; retrieval asks for it explicitly.
  embedding: { type: [Number], select: false, default: undefined },
});

chunkSchema.index({ userId: 1, documentId: 1, index: 1 });

export const Chunk = mongoose.model('Chunk', chunkSchema);
