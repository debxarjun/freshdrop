import crypto from 'node:crypto';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

export function asyncRoute<T extends Request = Request>(handler: (req: T, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => Promise.resolve(handler(req as T, res, next)).catch(next);
}

export function hashValue(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function safeEqualHash(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function orderNumber() {
  const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `FD-${day}-${crypto.randomInt(10000, 100000)}`;
}
