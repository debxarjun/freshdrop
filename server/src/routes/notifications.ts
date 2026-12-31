import { Router } from 'express';
import { prisma } from '../config/prisma';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { asyncRoute } from '../utils';

export const notificationRouter = Router();
notificationRouter.use(requireAuth);
notificationRouter.get('/', asyncRoute(async (req: AuthRequest, res) => {
  const notifications = await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  return res.json({ notifications });
}));
notificationRouter.patch('/:id/read', asyncRoute(async (req: AuthRequest, res) => {
  const result = await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: { readAt: new Date() } });
  if (!result.count) return res.status(404).json({ error: 'Notification not found.' });
  return res.json({ ok: true });
}));

