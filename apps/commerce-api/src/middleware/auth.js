import crypto from 'node:crypto';
import { unauthorized } from '../utils/errors.js';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function createToken(payload, secret, ttlSeconds = 60 * 60 * 24 * 7) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedBody = base64UrlEncode(JSON.stringify(body));
  const signingInput = `${encodedHeader}.${encodedBody}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${signingInput}.${signature}`;
}

export function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedBody, signature] = parts;
  const signingInput = `${encodedHeader}.${encodedBody}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encodedBody));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < now) return null;
    if (!payload.sub) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export function createAuthMiddleware(store, jwtSecret) {
  return {
    requireAuth(req, _res, next) {
      const token = extractBearerToken(req);
      if (!token) return next(unauthorized('Missing Bearer token.', 'MISSING_TOKEN'));
      const payload = verifyToken(token, jwtSecret);
      if (!payload) return next(unauthorized('Invalid or expired session token.', 'INVALID_TOKEN'));
      const user = store.getUserById(payload.sub);
      if (!user) return next(unauthorized('Account no longer exists.', 'USER_NOT_FOUND'));
      req.user = store.sanitizeUser(user);
      req.token = token;
      return next();
    },

    optionalAuth(req, _res, next) {
      const token = extractBearerToken(req);
      if (!token) return next();
      const payload = verifyToken(token, jwtSecret);
      if (!payload) return next();
      const user = store.getUserById(payload.sub);
      if (user) {
        req.user = store.sanitizeUser(user);
        req.token = token;
      }
      return next();
    },
  };
}
