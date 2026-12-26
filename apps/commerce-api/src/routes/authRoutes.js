import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../db/store.js';
import { createToken } from '../middleware/auth.js';
import { conflict, unauthorized } from '../utils/errors.js';

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(120),
  defaultAddress: z.string().max(240).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const demoLoginSchema = z.object({
  userId: z.string().min(1),
});

const prefsSchema = z.object({
  dietary: z.enum(['any', 'vegetarian', 'vegan']).optional(),
  excludedAllergens: z.array(z.string()).optional(),
  spicePreference: z.enum(['mild', 'medium', 'hot', 'extra_hot']).optional(),
  budgetInr: z.number().min(50).max(5000).optional(),
  defaultAddress: z.string().max(240).optional(),
});

export function createAuthRoutes(store, authMiddleware, { jwtSecret, tokenTtlSeconds }) {
  const router = Router();

  router.get('/demo-users', (_req, res) => {
    const demoEmails = new Set(['arjun@twiggy.ai', 'priya@twiggy.ai']);
    const demos = store
      .getState()
      .users.filter((u) => demoEmails.has(u.email))
      .map((u) => store.sanitizeUser(u));
    res.json({ users: demos });
  });

  router.post('/register', (req, res, next) => {
    try {
      const parsed = registerSchema.parse(req.body);
      if (store.getUserByEmail(parsed.email)) {
        return next(conflict('An account with this email already exists.', undefined, 'EMAIL_EXISTS'));
      }
      const user = {
        id: `user_${crypto.randomBytes(4).toString('hex')}`,
        name: parsed.name.trim(),
        email: parsed.email.trim().toLowerCase(),
        passwordHash: hashPassword(parsed.password),
        defaultAddress: parsed.defaultAddress?.trim() || 'Flat 101, Residency Road, Bengaluru',
        preferences: {
          dietary: 'any',
          excludedAllergens: [],
          spicePreference: 'medium',
          budgetInr: 400,
        },
        createdAt: new Date().toISOString(),
      };
      store.getState().users.push(user);
      store.save();
      const token = createToken({ sub: user.id, email: user.email, name: user.name }, jwtSecret, tokenTtlSeconds);
      res.status(201).json({ token, user: store.sanitizeUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', (req, res, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const user = store.getUserByEmail(parsed.email);
      if (!user || !verifyPassword(parsed.password, user.passwordHash)) {
        return next(unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS'));
      }
      const token = createToken({ sub: user.id, email: user.email, name: user.name }, jwtSecret, tokenTtlSeconds);
      res.json({ token, user: store.sanitizeUser(user) });
    } catch (err) {
      next(err);
    }
  });

  // Seamless one-click demo persona switcher (only allows seeded demo accounts)
  router.post('/demo-session', (req, res, next) => {
    try {
      const { userId } = demoLoginSchema.parse(req.body);
      const allowed = new Set(['user_arjun', 'user_priya']);
      if (!allowed.has(userId)) {
        return next(unauthorized('Demo session is only available for demo personas.', 'DEMO_USER_NOT_ALLOWED'));
      }
      const user = store.getUserById(userId);
      if (!user) return next(unauthorized('Demo user not found.', 'USER_NOT_FOUND'));
      const token = createToken({ sub: user.id, email: user.email, name: user.name }, jwtSecret, tokenTtlSeconds);
      res.json({ token, user: store.sanitizeUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authMiddleware.requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  router.patch('/preferences', authMiddleware.requireAuth, (req, res, next) => {
    try {
      const parsed = prefsSchema.parse(req.body);
      const user = store.getUserById(req.user.id);
      if (parsed.defaultAddress !== undefined) user.defaultAddress = parsed.defaultAddress.trim();
      user.preferences = {
        ...user.preferences,
        ...(parsed.dietary !== undefined ? { dietary: parsed.dietary } : {}),
        ...(parsed.excludedAllergens !== undefined ? { excludedAllergens: parsed.excludedAllergens } : {}),
        ...(parsed.spicePreference !== undefined ? { spicePreference: parsed.spicePreference } : {}),
        ...(parsed.budgetInr !== undefined ? { budgetInr: parsed.budgetInr } : {}),
      };
      store.save();
      res.json({ user: store.sanitizeUser(user) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
