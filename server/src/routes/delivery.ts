import { Router } from 'express';
import { DeliveryStatus, OrderStatus, PaymentStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { emitOrder, emitUser } from '../realtime';
import { asyncRoute, hashValue, safeEqualHash } from '../utils';

export const deliveryRouter = Router();
deliveryRouter.use(requireAuth, requireRole(UserRole.DELIVERY));

async function partnerFor(userId: string) {
  return prisma.deliveryPartner.findUnique({ where: { userId } });
}

deliveryRouter.get('/me', asyncRoute(async (req: AuthRequest, res) => {
  const partner = await partnerFor(req.user!.id);
  if (!partner) return res.status(404).json({ error: 'Delivery profile not found.' });
  return res.json({ partner });
}));

deliveryRouter.patch('/availability', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ isOnline: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose online or offline.' });
  const partner = await prisma.deliveryPartner.update({ where: { userId: req.user!.id }, data: { isOnline: parsed.data.isOnline } });
  return res.json({ partner });
}));

deliveryRouter.get('/orders', asyncRoute(async (req: AuthRequest, res) => {
  const partner = await partnerFor(req.user!.id);
  if (!partner) return res.status(404).json({ error: 'Delivery profile not found.' });
  const assignments = await prisma.deliveryAssignment.findMany({ where: { partnerId: partner.id, status: { notIn: [DeliveryStatus.DELIVERED, DeliveryStatus.CANCELLED] } }, include: { order: { include: { items: true, address: true, user: { select: { name: true, phone: true } } } } }, orderBy: { assignedAt: 'desc' } });
  return res.json({ assignments });
}));

deliveryRouter.patch('/orders/:orderId/status', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ status: z.nativeEnum(DeliveryStatus), otp: z.string().length(6).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a valid delivery status.' });
  const partner = await partnerFor(req.user!.id);
  if (!partner) return res.status(404).json({ error: 'Delivery profile not found.' });
  const assignment = await prisma.deliveryAssignment.findFirst({ where: { orderId: req.params.orderId, partnerId: partner.id }, include: { order: { include: { items: true } } } });
  if (!assignment) return res.status(404).json({ error: 'This order is not assigned to you.' });
  const status = parsed.data.status;
  const orderStatus = status === DeliveryStatus.ACCEPTED ? OrderStatus.PREPARING : status === DeliveryStatus.PICKED_UP ? OrderStatus.PICKED_UP : status === DeliveryStatus.OUT_FOR_DELIVERY ? OrderStatus.OUT_FOR_DELIVERY : status === DeliveryStatus.DELIVERED ? OrderStatus.DELIVERED : OrderStatus.CANCELLED;
  if (status === DeliveryStatus.DELIVERED) {
    if (!parsed.data.otp || !assignment.order.deliveryOtpHash || !safeEqualHash(assignment.order.deliveryOtpHash, hashValue(parsed.data.otp))) return res.status(401).json({ error: 'Enter the customer’s six-digit delivery code.' });
  }
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.deliveryAssignment.update({ where: { id: assignment.id }, data: { status, ...(status === DeliveryStatus.DELIVERED ? { completedAt: new Date() } : {}) } });
    await tx.order.update({ where: { id: assignment.orderId }, data: { status: orderStatus, ...(status === DeliveryStatus.DELIVERED && assignment.order.paymentMethod === 'COD' ? { paymentStatus: PaymentStatus.PAID } : {}), statusHistory: { create: { status: orderStatus, note: `Delivery ${status.toLowerCase().replaceAll('_', ' ')}` } } } });
    if (status === DeliveryStatus.DELIVERED) {
      for (const item of assignment.order.items) {
        const inventory = item.variantId ? await tx.inventory.findUnique({ where: { variantId: item.variantId } }) : await tx.inventory.findUnique({ where: { productId: item.productId } });
        if (inventory) await tx.inventory.update({ where: { id: inventory.id }, data: { reserved: { decrement: Math.min(inventory.reserved, item.quantity) } } });
      }
      if (assignment.order.paymentMethod === 'COD') await tx.payment.updateMany({ where: { orderId: assignment.orderId }, data: { status: PaymentStatus.PAID } });
    }
    return next;
  });
  emitOrder(assignment.orderId, 'order:status_updated', { orderId: assignment.orderId, status: orderStatus });
  emitUser(assignment.order.userId, 'order:status_updated', { orderId: assignment.orderId, status: orderStatus });
  return res.json({ assignment: updated, status: orderStatus });
}));

deliveryRouter.post('/location', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ orderId: z.string(), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Send a valid map location.' });
  const partner = await partnerFor(req.user!.id);
  if (!partner) return res.status(404).json({ error: 'Delivery profile not found.' });
  const assignment = await prisma.deliveryAssignment.findFirst({ where: { orderId: parsed.data.orderId, partnerId: partner.id, status: { in: [DeliveryStatus.ACCEPTED, DeliveryStatus.PICKED_UP, DeliveryStatus.OUT_FOR_DELIVERY] } }, include: { order: { select: { userId: true } } } });
  if (!assignment) return res.status(404).json({ error: 'No active order is assigned to you.' });
  const updated = await prisma.deliveryPartner.update({ where: { id: partner.id }, data: { latitude: parsed.data.latitude, longitude: parsed.data.longitude, lastSeenAt: new Date() } });
  const location = { orderId: parsed.data.orderId, latitude: updated.latitude, longitude: updated.longitude, updatedAt: updated.lastSeenAt };
  emitOrder(parsed.data.orderId, 'delivery:location_updated', location);
  emitUser(assignment.order.userId, 'delivery:location_updated', location);
  return res.json({ location });
}));
