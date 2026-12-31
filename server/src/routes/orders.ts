import { Router } from 'express';
import { randomInt } from 'node:crypto';
import { OrderStatus, PaymentStatus, Prisma, UserRole } from '@prisma/client';
import { z } from 'zod';
import { inngest } from '../config/inngest';
import { prisma } from '../config/prisma';
import { emitAdmins, emitOrder, emitUser } from '../realtime';
import { asyncRoute, hashValue, orderNumber } from '../utils';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';

export const orderRouter = Router();
orderRouter.use(requireAuth);

orderRouter.post('/', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ addressId: z.string().min(1), paymentMethod: z.enum(['COD', 'STRIPE', 'RAZORPAY']).default('COD'), requestedSlot: z.string().max(100).optional(), deliveryNotes: z.string().max(300).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a delivery address and payment method.' });
  if (parsed.data.paymentMethod === 'STRIPE' && !process.env.STRIPE_SECRET_KEY) return res.status(503).json({ error: 'Card payments are not configured yet. Add Stripe keys or choose cash on delivery.' });
  if (parsed.data.paymentMethod === 'RAZORPAY' && (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)) return res.status(503).json({ error: 'UPI and card payments are not configured yet. Add Razorpay keys or choose cash on delivery.' });
  const address = await prisma.address.findFirst({ where: { id: parsed.data.addressId, userId: req.user!.id } });
  if (!address) return res.status(404).json({ error: 'Choose one of your saved delivery addresses.' });
  const items = await prisma.cartItem.findMany({ where: { userId: req.user!.id }, include: { product: { include: { inventory: true } }, variant: { include: { inventory: true } } } });
  if (!items.length) return res.status(400).json({ error: 'Your bag is empty.' });
  const subtotal = items.reduce((sum, item) => sum + (item.variant?.price ?? item.product.price) * item.quantity, 0);
  const deliveryFee = subtotal >= 499 ? 0 : 35;
  const total = subtotal + deliveryFee;
  const deliveryCode = String(randomInt(100000, 1000000));
  const number = orderNumber();
  try {
    const order = await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const inventoryId = item.variant?.inventory?.id ?? item.product.inventory?.id;
        if (!inventoryId) throw new Error(`Inventory is not set for ${item.product.name}.`);
        const reserved = await tx.inventory.updateMany({ where: { id: inventoryId, quantity: { gte: item.quantity } }, data: { quantity: { decrement: item.quantity }, reserved: { increment: item.quantity } } });
        if (!reserved.count) throw new Error(`${item.product.name} just sold out. Remove it and try again.`);
      }
      const created = await tx.order.create({
        data: {
          orderNumber: number,
          userId: req.user!.id,
          addressId: address.id,
          status: parsed.data.paymentMethod === 'COD' ? OrderStatus.CONFIRMED : OrderStatus.PENDING,
          paymentMethod: parsed.data.paymentMethod,
          paymentStatus: PaymentStatus.PENDING,
          subtotal,
          deliveryFee,
          total,
          deliveryOtpHash: hashValue(deliveryCode),
          requestedSlot: parsed.data.requestedSlot,
          deliveryNotes: parsed.data.deliveryNotes,
          estimatedAt: new Date(Date.now() + 18 * 60000),
          items: { create: items.map((item) => ({ productId: item.productId, variantId: item.variantId, name: item.product.name, unit: item.variant?.unit ?? item.product.unit, price: item.variant?.price ?? item.product.price, quantity: item.quantity })) },
          payment: { create: { provider: parsed.data.paymentMethod, amount: total, status: PaymentStatus.PENDING } },
          statusHistory: { create: { status: parsed.data.paymentMethod === 'COD' ? OrderStatus.CONFIRMED : OrderStatus.PENDING, note: 'Order placed' } },
        },
        include: { items: true, address: true },
      });
      await tx.cartItem.deleteMany({ where: { userId: req.user!.id } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    emitUser(req.user!.id, 'order:status_updated', { orderId: order.id, orderNumber: order.orderNumber, status: order.status });
    emitAdmins('admin:order_created', { orderId: order.id, orderNumber: order.orderNumber, total: order.total });
    void inngest.send({ name: 'freshdrop/order.created', data: { orderId: order.id, userId: req.user!.id, orderNumber: order.orderNumber } }).catch(() => undefined);
    return res.status(201).json({ order, deliveryCode });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return res.status(409).json({ error: 'A stock update happened at the same time. Please try checkout again.' });
    if (error instanceof Error && (error.message.includes('sold out') || error.message.includes('Inventory is not set'))) return res.status(409).json({ error: error.message });
    throw error;
  }
}));

orderRouter.get('/', asyncRoute(async (req: AuthRequest, res) => {
  const orders = await prisma.order.findMany({ where: { userId: req.user!.id }, include: { items: true, address: true, assignment: { include: { partner: { include: { user: { select: { name: true, phone: true } } } } } } }, orderBy: { createdAt: 'desc' } });
  return res.json({ orders });
}));

orderRouter.get('/:id/track', asyncRoute(async (req: AuthRequest, res) => {
  const where = req.user!.role === UserRole.ADMIN ? { id: req.params.id } : { id: req.params.id, userId: req.user!.id };
  const order = await prisma.order.findFirst({
    where,
    include: {
      items: true,
      address: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
      assignment: { include: { partner: { include: { user: { select: { name: true, phone: true } } } } } },
    },
  });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  return res.json({ order, deliveryLocation: order.assignment?.partner.latitude != null && order.assignment.partner.longitude != null ? { latitude: order.assignment.partner.latitude, longitude: order.assignment.partner.longitude, updatedAt: order.assignment.partner.lastSeenAt } : null });
}));

orderRouter.post('/:id/cancel', asyncRoute(async (req: AuthRequest, res) => {
  const order = await prisma.order.findFirst({ where: { id: req.params.id, userId: req.user!.id }, include: { items: true } });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status !== OrderStatus.PENDING && order.status !== OrderStatus.CONFIRMED) return res.status(409).json({ error: 'This order is already being packed and can no longer be cancelled here.' });
  const updated = await prisma.$transaction(async (tx) => {
    for (const item of order.items) {
      const inventory = item.variantId ? await tx.inventory.findUnique({ where: { variantId: item.variantId } }) : await tx.inventory.findUnique({ where: { productId: item.productId } });
      if (inventory) await tx.inventory.update({ where: { id: inventory.id }, data: { quantity: { increment: item.quantity }, reserved: { decrement: item.quantity } } });
    }
    const cancelled = await tx.order.update({ where: { id: order.id }, data: { status: OrderStatus.CANCELLED, statusHistory: { create: { status: OrderStatus.CANCELLED, note: 'Cancelled by customer' } } } });
    await tx.payment.updateMany({ where: { orderId: order.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
    return cancelled;
  });
  emitOrder(updated.id, 'order:status_updated', { orderId: updated.id, status: updated.status });
  return res.json({ order: updated });
}));

orderRouter.post('/:id/reorder', asyncRoute(async (req: AuthRequest, res) => {
  const order = await prisma.order.findFirst({ where: { id: req.params.id, userId: req.user!.id }, include: { items: true } });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  for (const item of order.items) {
    const existing = await prisma.cartItem.findFirst({ where: { userId: req.user!.id, productId: item.productId, variantId: item.variantId } });
    if (existing) await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: { increment: item.quantity } } });
    else await prisma.cartItem.create({ data: { userId: req.user!.id, productId: item.productId, variantId: item.variantId, quantity: item.quantity } });
  }
  return res.json({ ok: true });
}));

export async function setOrderStatus(orderId: string, status: OrderStatus, note?: string) {
  const order = await prisma.order.update({ where: { id: orderId }, data: { status, statusHistory: { create: { status, note } } }, include: { user: { select: { id: true } }, items: true } });
  emitOrder(order.id, 'order:status_updated', { orderId: order.id, orderNumber: order.orderNumber, status: order.status, updatedAt: order.updatedAt });
  emitUser(order.user.id, 'order:status_updated', { orderId: order.id, orderNumber: order.orderNumber, status: order.status, updatedAt: order.updatedAt });
  emitAdmins('admin:order_updated', { orderId: order.id, status: order.status });
  return order;
}

export async function markOrderPaid(orderId: string, providerReference?: string) {
  const order = await prisma.order.update({ where: { id: orderId }, data: { status: OrderStatus.CONFIRMED, paymentStatus: PaymentStatus.PAID, payment: { update: { status: PaymentStatus.PAID, providerReference } }, statusHistory: { create: { status: OrderStatus.CONFIRMED, note: 'Payment confirmed' } } }, include: { user: { select: { id: true } } } });
  emitOrder(order.id, 'order:status_updated', { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus });
  emitUser(order.user.id, 'order:status_updated', { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus });
  return order;
}

export const adminOrderRouter = Router();
adminOrderRouter.use(requireAuth, requireRole(UserRole.ADMIN));
adminOrderRouter.get('/', asyncRoute(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status as OrderStatus : undefined;
  const orders = await prisma.order.findMany({ where: status ? { status } : {}, include: { user: { select: { id: true, name: true, phone: true, email: true } }, address: true, items: true, assignment: { include: { partner: { include: { user: { select: { name: true, phone: true } } } } } } }, orderBy: { createdAt: 'desc' }, take: 100 });
  return res.json({ orders });
}));
adminOrderRouter.patch('/:id/status', asyncRoute(async (req, res) => {
  const parsed = z.object({ status: z.nativeEnum(OrderStatus), note: z.string().max(200).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a valid order status.' });
  const order = await setOrderStatus(req.params.id, parsed.data.status, parsed.data.note);
  return res.json({ order });
}));

