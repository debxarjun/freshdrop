import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { asyncRoute } from '../utils';

export const addressRouter = Router();
const addressInput = z.object({ label: z.string().min(1).max(32), line1: z.string().min(4), line2: z.string().optional(), landmark: z.string().optional(), city: z.string().min(2), state: z.string().min(2), postalCode: z.string().min(4).max(12), latitude: z.number().optional(), longitude: z.number().optional(), isDefault: z.boolean().optional() });

addressRouter.use(requireAuth);
addressRouter.get('/', asyncRoute(async (req: AuthRequest, res) => {
  const addresses = await prisma.address.findMany({ where: { userId: req.user!.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  return res.json({ addresses });
}));
addressRouter.post('/', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = addressInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the address fields.' });
  const data = parsed.data;
  const address = await prisma.$transaction(async (tx) => {
    const hasAddress = await tx.address.count({ where: { userId: req.user!.id } });
    if (data.isDefault || hasAddress === 0) await tx.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
    return tx.address.create({ data: { ...data, isDefault: data.isDefault || hasAddress === 0, userId: req.user!.id } });
  });
  return res.status(201).json({ address });
}));
addressRouter.patch('/:id', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = addressInput.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the address fields.' });
  const owned = await prisma.address.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
  if (!owned) return res.status(404).json({ error: 'Address not found.' });
  const address = await prisma.$transaction(async (tx) => {
    if (parsed.data.isDefault) await tx.address.updateMany({ where: { userId: req.user!.id }, data: { isDefault: false } });
    return tx.address.update({ where: { id: owned.id }, data: parsed.data });
  });
  return res.json({ address });
}));
addressRouter.delete('/:id', asyncRoute(async (req: AuthRequest, res) => {
  const result = await prisma.address.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!result.count) return res.status(404).json({ error: 'Address not found.' });
  return res.status(204).end();
}));
