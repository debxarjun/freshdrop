import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';

export type AuthUser = { id: string; role: UserRole; name?: string };
export type AuthRequest = Request & { user?: AuthUser };

export function signAccessToken(user: AuthUser) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required');
  return jwt.sign({ sub: user.id, role: user.role, name: user.name }, secret, {
    expiresIn: (process.env.ACCESS_TOKEN_TTL || '15m') as jwt.SignOptions['expiresIn'],
  });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is required');
    const claims = jwt.verify(token, secret) as jwt.JwtPayload;
    if (typeof claims.sub !== 'string' || typeof claims.role !== 'string') throw new Error('Invalid token');
    req.user = { id: claims.sub, role: claims.role as UserRole, name: typeof claims.name === 'string' ? claims.name : undefined };
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Sign in to continue.' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'You do not have access to this area.' });
    return next();
  };
}
