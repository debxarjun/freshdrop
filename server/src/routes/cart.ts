import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { getRedis } from '../config/redis';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { asyncRoute } from '../utils';

export const cartRouter = Router();
cartRouter.use(requireAuth);

async function readCart(userId: string) {
  const cache = await getRedis();
  const key = `cart:${userId}`;
  if (cache) {
    try {
      const cached = await cache.get(key);
      if (cached) return JSON.parse(cached);
    } catch { /* fall back to PostgreSQL */ }
  }
  const items = await prisma.cartItem.findMany({ where: { userId }, include: { product: { include: { inventory: true, category: true } }, variant: true }, orderBy: { createdAt: 'asc' } });
  const mapped = items.map((item) => ({ ...item, unitPrice: item.variant?.price || item.product.price, lineTotal: (item.variant?.price || item.product.price) * item.quantity }));
  if (cache) await cache.set(key, JSON.stringify(mapped), { EX: 300 }).catch(() => undefined);
  return mapped;
}

async function invalidateCart(userId: string) {
  const cache = await getRedis();
  if (cache) await cache.del(`cart:${userId}`).catch(() => undefined);
}

cartRouter.get('/', asyncRoute(async (req: AuthRequest, res) => {
  const items = await readCart(req.user!.id);
  const subtotal = items.reduce((sum: number, item: { lineTotal: number }) => sum + item.lineTotal, 0);
  return res.json({ items, subtotal, deliveryFee: subtotal >= 499 ? 0 : subtotal ? 35 : 0, total: subtotal + (subtotal >= 499 ? 0 : subtotal ? 35 : 0) });
}));

cartRouter.post('/items', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ productId: z.string().min(1), variantId: z.string().optional(), quantity: z.number().int().min(1).max(50).default(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a valid product and quantity.' });
  const { productId, variantId, quantity } = parsed.data;
  const product = await prisma.product.findFirst({ where: { id: productId, isActive: true }, include: { inventory: true } });
  if (!product) return res.status(404).json({ error: 'This product is no longer available.' });
  const variant = variantId ? await prisma.productVariant.findFirst({ where: { id: variantId, productId, isActive: true }, include: { inventory: true } }) : null;
  if (variantId && !variant) return res.status(404).json({ error: 'This size is not available.' });
  const available = (variant?.inventory?.quantity ?? product.inventory?.quantity ?? 0) - (variant?.inventory?.reserved ?? product.inventory?.reserved ?? 0);
  const existing = await prisma.cartItem.findFirst({ where: { userId: req.user!.id, productId, variantId: variantId || null } });
  const nextQuantity = quantity + (existing?.quantity || 0);
  if (available < nextQuantity) return res.status(409).json({ error: `Only ${Math.max(0, available)} left right now.` });
  const item = existing
    ? await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: nextQuantity }, include: { product: { include: { inventory: true, category: true } }, variant: true } })
    : await prisma.cartItem.create({ data: { userId: req.user!.id, productId, variantId, quantity }, include: { product: { include: { inventory: true, category: true } }, variant: true } });
  await invalidateCart(req.user!.id);
  return res.status(existing ? 200 : 201).json({ item });
}));

cartRouter.patch('/items/:id', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ quantity: z.number().int().min(0).max(50) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid quantity.' });
  const owned = await prisma.cartItem.findFirst({ where: { id: req.params.id, userId: req.user!.id }, include: { product: { include: { inventory: true } }, variant: { include: { inventory: true } } } });
  if (!owned) return res.status(404).json({ error: 'Cart item not found.' });
  if (parsed.data.quantity === 0) await prisma.cartItem.delete({ where: { id: owned.id } });
  else {
    const available = (owned.variant?.inventory?.quantity ?? owned.product.inventory?.quantity ?? 0) - (owned.variant?.inventory?.reserved ?? owned.product.inventory?.reserved ?? 0);
    if (parsed.data.quantity > available) return res.status(409).json({ error: `Only ${Math.max(0, available)} left right now.` });
    await prisma.cartItem.update({ where: { id: owned.id }, data: { quantity: parsed.data.quantity } });
  }
  await invalidateCart(req.user!.id);
  return res.json({ ok: true });
}));

cartRouter.delete('/items/:id', asyncRoute(async (req: AuthRequest, res) => {
  await prisma.cartItem.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  await invalidateCart(req.user!.id);
  return res.status(204).end();
}));

cartRouter.delete('/', asyncRoute(async (req: AuthRequest, res) => {
  await prisma.cartItem.deleteMany({ where: { userId: req.user!.id } });
  await invalidateCart(req.user!.id);
  return res.status(204).end();
}));
