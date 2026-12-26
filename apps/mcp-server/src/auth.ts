import type { NextFunction, Request, Response } from 'express';
import { mcpConfig } from './config.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  defaultAddress?: string;
  preferences?: {
    dietary?: string;
    excludedAllergens?: string[];
    spicePreference?: string;
    budgetInr?: number;
  };
}

export interface AuthContext {
  user: AuthenticatedUser;
  token: string;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export async function verifyTokenWithCommerceApi(
  token: string,
  commerceApiUrl: string = mcpConfig.commerceApiUrl
): Promise<AuthenticatedUser | null> {
  try {
    const res = await fetch(`${commerceApiUrl}/api/auth/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: AuthenticatedUser };
    return data.user?.id ? data.user : null;
  } catch {
    return null;
  }
}

export function requireMcpAuth(commerceApiUrl: string = mcpConfig.commerceApiUrl) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'Unauthorized: Missing Bearer token. Authenticate via Twiggy Commerce API /api/auth/login.',
        },
        id: null,
      });
      return;
    }

    const user = await verifyTokenWithCommerceApi(token, commerceApiUrl);
    if (!user) {
      res.status(401).json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'Unauthorized: Invalid or expired Bearer token.',
        },
        id: null,
      });
      return;
    }

    (req as Request & { authContext?: AuthContext }).authContext = { user, token };
    next();
  };
}
