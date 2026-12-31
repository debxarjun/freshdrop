import { Router } from 'express';
import { OrderStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncRoute } from '../utils';
import { setOrderStatus } from './orders';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole(UserRole.ADMIN));

adminRouter.get('/dashboard', asyncRoute(async (_req, res) => {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [ordersToday, pendingOrders, products, lowStock, users, revenue, recentOrders] = await Promise.all([
    prisma.order.count({ where: { createdAt: { gte: since } } }),
    prisma.order.count({ where: { status: { in: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PREPARING] } } }),
    prisma.product.count({ where: { isActive: true } }),
    prisma.inventory.count({ where: { quantity: { lte: 5 } } }),
    prisma.user.count({ where: { role: UserRole.CUSTOMER, isActive: true } }),
    prisma.order.aggregate({ where: { paymentStatus: 'PAID' }, _sum: { total: true } }),
    prisma.order.findMany({ take: 8, orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true, phone: true } }, items: true } }),
  ]);
  return res.json({ metrics: { ordersToday, pendingOrders, products, lowStock, customers: users, paidRevenue: revenue._sum.total || 0 }, recentOrders });
}));

adminRouter.get('/products', asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const products = await prisma.product.findMany({ where: q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { brand: { contains: q, mode: 'insensitive' } }] } : {}, include: { category: true, inventory: true, variants: true }, orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }], take: 200 });
  return res.json({ products });
}));

adminRouter.post('/products', asyncRoute(async (req, res) => {
  const parsed = z.object({ name: z.string().min(2), categoryId: z.string(), description: z.string().optional(), brand: z.string().optional(), unit: z.string().min(1), price: z.number().int().nonnegative(), originalPrice: z.number().int().positive().optional(), imageUrl: z.string().url().optional().or(z.literal('')), stock: z.number().int().nonnegative().default(0), isDeal: z.boolean().default(false), isFeatured: z.boolean().default(false) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check the product details.' });
  const data = parsed.data;
  const slugBase = data.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const slug = `${slugBase}-${Date.now().toString(36)}`;
  const product = await prisma.product.create({ data: { name: data.name, slug, categoryId: data.categoryId, description: data.description, brand: data.brand, unit: data.unit, price: data.price, originalPrice: data.originalPrice, imageUrl: data.imageUrl || null, isDeal: data.isDeal, isFeatured: data.isFeatured, inventory: { create: { quantity: data.stock } } }, include: { category: true, inventory: true } });
  return res.status(201).json({ product });
}));

adminRouter.patch('/products/:id', asyncRoute(async (req, res) => {
  const parsed = z.object({ name: z.string().min(2).optional(), categoryId: z.string().optional(), description: z.string().optional(), brand: z.string().optional(), unit: z.string().optional(), price: z.number().int().nonnegative().optional(), originalPrice: z.number().int().positive().nullable().optional(), imageUrl: z.string().url().nullable().optional(), isDeal: z.boolean().optional(), isFeatured: z.boolean().optional(), isActive: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the product details.' });
  const product = await prisma.product.update({ where: { id: req.params.id }, data: parsed.data });
  return res.json({ product });
}));

adminRouter.delete('/products/:id', asyncRoute(async (req, res) => {
  const product = await prisma.product.update({ where: { id: req.params.id }, data: { isActive: false } });
  return res.json({ product });
}));

adminRouter.patch('/inventory/:productId', asyncRoute(async (req, res) => {
  const parsed = z.object({ adjustment: z.number().int().min(-100000).max(100000), reason: z.string().min(3).max(180) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Add a stock adjustment and reason.' });
  const inventory = await prisma.inventory.findUnique({ where: { productId: req.params.productId } });
  if (!inventory) return res.status(404).json({ error: 'Inventory record not found.' });
  if (inventory.quantity + parsed.data.adjustment < inventory.reserved) return res.status(409).json({ error: 'This change would put available stock below reserved orders.' });
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: { increment: parsed.data.adjustment } } });
    await tx.inventoryLog.create({ data: { productId: req.params.productId, inventoryId: inventory.id, change: parsed.data.adjustment, reason: parsed.data.reason } });
    return next;
  });
  return res.json({ inventory: updated });
}));

adminRouter.get('/delivery/partners', asyncRoute(async (_req, res) => {
  const partners = await prisma.deliveryPartner.findMany({ include: { user: { select: { id: true, name: true, phone: true, isActive: true } }, assignments: { where: { status: { notIn: ['DELIVERED', 'CANCELLED'] } }, include: { order: { select: { id: true, orderNumber: true, status: true, total: true } } } } }, orderBy: [{ isOnline: 'desc' }, { updatedAt: 'desc' }] });
  return res.json({ partners });
}));

adminRouter.post('/delivery/partners', asyncRoute(async (req, res) => {
  const parsed = z.object({ name: z.string().min(2), phone: z.string().min(8), email: z.string().email().optional(), vehicle: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Add a name, phone number, and optional email.' });
  const data = parsed.data;
  const user = await prisma.user.upsert({ where: { phone: data.phone }, update: { name: data.name, role: UserRole.DELIVERY }, create: { name: data.name, phone: data.phone, email: data.email, role: UserRole.DELIVERY } });
  const partner = await prisma.deliveryPartner.upsert({ where: { userId: user.id }, update: { vehicle: data.vehicle }, create: { userId: user.id, vehicle: data.vehicle } });
  return res.status(201).json({ partner: { ...partner, user } });
}));

adminRouter.post('/delivery/assign', asyncRoute(async (req, res) => {
  const parsed = z.object({ orderId: z.string().min(1), partnerId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose an order and delivery partner.' });
  const [order, partner] = await Promise.all([prisma.order.findUnique({ where: { id: parsed.data.orderId } }), prisma.deliveryPartner.findUnique({ where: { id: parsed.data.partnerId } })]);
  if (!order || !partner) return res.status(404).json({ error: 'Order or delivery partner not found.' });
  const assignment = await prisma.deliveryAssignment.upsert({ where: { orderId: order.id }, update: { partnerId: partner.id, status: 'ASSIGNED', assignedAt: new Date() }, create: { orderId: order.id, partnerId: partner.id } });
  if (order.status === OrderStatus.CONFIRMED || order.status === OrderStatus.PREPARING) await setOrderStatus(order.id, OrderStatus.PREPARING, 'Delivery partner assigned');
  return res.status(201).json({ assignment });
}));

adminRouter.get('/customers', asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const customers = await prisma.user.findMany({ where: { role: UserRole.CUSTOMER, ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {}) }, select: { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true, _count: { select: { orders: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
  return res.json({ customers });
}));

adminRouter.patch('/customers/:id', asyncRoute(async (req, res) => {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose an account status.' });
  const user = await prisma.user.update({ where: { id: req.params.id, role: UserRole.CUSTOMER }, data: parsed.data, select: { id: true, name: true, email: true, phone: true, isActive: true } });
  return res.json({ user });
}));
