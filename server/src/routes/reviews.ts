import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { asyncRoute } from '../utils';

export const reviewRouter = Router();
reviewRouter.use(requireAuth);
reviewRouter.post('/:productId', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(500).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a rating from one to five stars.' });
  const bought = await prisma.orderItem.findFirst({ where: { productId: req.params.productId, order: { userId: req.user!.id, status: 'DELIVERED' } } });
  if (!bought) return res.status(403).json({ error: 'Reviews are available after a delivered order.' });
  const review = await prisma.review.upsert({ where: { userId_productId: { userId: req.user!.id, productId: req.params.productId } }, update: parsed.data, create: { ...parsed.data, userId: req.user!.id, productId: req.params.productId } });
  return res.status(201).json({ review });
}));

