import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, signToken } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email });

router.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const name = String(req.body.name ?? '').trim().slice(0, 80);
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const password = String(req.body.password ?? '');

    if (!EMAIL_RE.test(email) || email.length > 254) throw new AppError(400, 'Enter a valid email address.');
    if (password.length < 8) throw new AppError(400, 'Password must be at least 8 characters.');
    if (password.length > 128) throw new AppError(400, 'Password is too long.');

    if (await User.exists({ email })) throw new AppError(409, 'An account with this email already exists.');

    const passwordHash = await bcrypt.hash(password, 12);
    let user;
    try {
      user = await User.create({ name, email, passwordHash });
    } catch (err) {
      if (err.code === 11000) throw new AppError(409, 'An account with this email already exists.');
      throw err;
    }
    res.status(201).json({ token: signToken(user._id), user: publicUser(user) });
  }),
);

router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const password = String(req.body.password ?? '');

    const user = await User.findOne({ email }).select('+passwordHash');
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new AppError(401, 'Incorrect email or password.');

    res.json({ token: signToken(user._id), user: publicUser(user) });
  }),
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId);
    if (!user) throw new AppError(401, 'Please sign in again.');
    res.json({ user: publicUser(user) });
  }),
);

export default router;
