import { Router, type Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { randomInt } from 'node:crypto';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth, signAccessToken, type AuthRequest } from '../middleware/auth';
import { asyncRoute, hashValue, safeEqualHash } from '../utils';

export const authRouter = Router();
const credentials = z.object({ email: z.string().email().optional(), phone: z.string().min(8).optional(), password: z.string().min(8) });
const cleanUser = (user: { id: string; name: string; email: string | null; phone: string | null; role: UserRole }) => ({
  id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role,
});

async function issueSession(user: { id: string; name: string; role: UserRole; email: string | null; phone: string | null }, res: Response) {
  const refreshSecret = process.env.JWT_REFRESH_SECRET;
  if (!refreshSecret) throw new Error('JWT_REFRESH_SECRET is required');
  const accessToken = signAccessToken({ id: user.id, name: user.name, role: user.role });
  const refreshToken = jwt.sign({ sub: user.id }, refreshSecret, { expiresIn: `${Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30)}d` });
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashValue(refreshToken),
      expiresAt: new Date(Date.now() + Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30) * 86400000),
    },
  });
  res.cookie('freshdrop_refresh', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30) * 86400000,
  });
  res.json({ accessToken, user: cleanUser(user) });
}

authRouter.post('/register', asyncRoute(async (req, res) => {
  const parsed = z.object({ name: z.string().min(2), email: z.string().email(), phone: z.string().min(8).optional(), password: z.string().min(8) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check your details.' });
  const data = parsed.data;
  const passwordHash = await bcrypt.hash(data.password, 12);
  try {
    const user = await prisma.user.create({ data: { name: data.name, email: data.email.toLowerCase(), phone: data.phone, passwordHash } });
    return issueSession(user, res);
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return res.status(409).json({ error: 'That email or phone is already registered.' });
    throw error;
  }
}));

authRouter.post('/login', asyncRoute(async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success || (!parsed.data.email && !parsed.data.phone)) return res.status(400).json({ error: 'Enter your email or phone and password.' });
  const identity = [parsed.data.email ? { email: parsed.data.email.toLowerCase() } : null, parsed.data.phone ? { phone: parsed.data.phone } : null].filter((value): value is { email: string } | { phone: string } => value !== null);
  const user = await prisma.user.findFirst({ where: { OR: identity } });
  if (!user?.passwordHash || !user.isActive || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return res.status(401).json({ error: 'Those details did not match.' });
  return issueSession(user, res);
}));

authRouter.post('/otp/send', asyncRoute(async (req, res) => {
  const parsed = z.object({ phone: z.string().min(8).max(24) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid phone number.' });
  const phone = parsed.data.phone.trim();
  const code = process.env.NODE_ENV === 'production' ? String(randomInt(100000, 1000000)) : (process.env.OTP_DEV_CODE || '123456');
  const expiresAt = new Date(Date.now() + Number(process.env.OTP_TTL_MINUTES || 5) * 60000);
  await prisma.otp.create({ data: { phone, codeHash: hashValue(code), purpose: 'LOGIN', expiresAt } });
  if (process.env.SMTP_HOST) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    });
    const account = await prisma.user.findFirst({ where: { phone } });
    if (account?.email) await transporter.sendMail({ from: process.env.SMTP_FROM, to: account.email, subject: 'Your Freshdrop sign-in code', text: `Your Freshdrop code is ${code}. It expires in ${process.env.OTP_TTL_MINUTES || 5} minutes.` });
  } else if (process.env.NODE_ENV === 'production') {
    return res.status(503).json({ error: 'Phone sign-in is not configured yet. Add an OTP provider or use email and password.' });
  }
  return res.json({ message: 'Your sign-in code is ready.', expiresInSeconds: Number(process.env.OTP_TTL_MINUTES || 5) * 60, ...(process.env.NODE_ENV !== 'production' ? { developmentCode: code } : {}) });
}));

authRouter.post('/otp/verify', asyncRoute(async (req, res) => {
  const parsed = z.object({ phone: z.string().min(8).max(24), code: z.string().length(6), name: z.string().min(2).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter the six-digit code.' });
  const { phone, code, name } = parsed.data;
  const challenge = await prisma.otp.findFirst({ where: { phone, purpose: 'LOGIN', usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
  if (!challenge || challenge.attempts >= 5 || !safeEqualHash(challenge.codeHash, hashValue(code))) {
    if (challenge) await prisma.otp.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
    return res.status(401).json({ error: 'That code expired or did not match.' });
  }
  await prisma.otp.update({ where: { id: challenge.id }, data: { usedAt: new Date() } });
  const user = await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { phone, name: name || 'Freshdrop customer', role: UserRole.CUSTOMER },
  });
  if (!user.isActive) return res.status(403).json({ error: 'This account is paused. Contact support.' });
  return issueSession(user, res);
}));

authRouter.post('/refresh', asyncRoute(async (req, res) => {
  const token = req.cookies?.freshdrop_refresh as string | undefined;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;
  if (!token || !refreshSecret) return res.status(401).json({ error: 'Sign in to continue.' });
  try {
    const claims = jwt.verify(token, refreshSecret) as jwt.JwtPayload;
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hashValue(token) }, include: { user: true } });
    if (!stored || stored.revokedAt || stored.expiresAt <= new Date() || stored.user.id !== claims.sub || !stored.user.isActive) throw new Error('Invalid session');
    await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return issueSession(stored.user, res);
  } catch {
    res.clearCookie('freshdrop_refresh', { path: '/api/auth' });
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}));

authRouter.post('/logout', asyncRoute(async (req, res) => {
  const token = req.cookies?.freshdrop_refresh as string | undefined;
  if (token) await prisma.refreshToken.updateMany({ where: { tokenHash: hashValue(token), revokedAt: null }, data: { revokedAt: new Date() } });
  res.clearCookie('freshdrop_refresh', { path: '/api/auth' });
  return res.json({ ok: true });
}));

authRouter.get('/me', requireAuth, asyncRoute(async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { id: true, name: true, email: true, phone: true, role: true, addresses: true } });
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  return res.json({ user });
}));
