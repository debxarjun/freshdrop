import crypto from 'node:crypto';
import express, { Router } from 'express';
import Razorpay from 'razorpay';
import Stripe from 'stripe';
import { PaymentStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { markOrderPaid } from './orders';
import { asyncRoute } from '../utils';

export const paymentRouter = Router();
export const paymentWebhookRouter = Router();
paymentRouter.use(requireAuth);

function stripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

paymentRouter.get('/config', asyncRoute(async (_req, res) => {
  return res.json({ stripe: Boolean(process.env.STRIPE_SECRET_KEY), razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) });
}));

paymentRouter.post('/stripe/session', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ orderId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Select an order first.' });
  const client = stripeClient();
  if (!client) return res.status(503).json({ error: 'Card payments are not configured. Choose cash on delivery for this demo.' });
  const order = await prisma.order.findFirst({ where: { id: parsed.data.orderId, userId: req.user!.id, paymentMethod: 'STRIPE' }, include: { items: true, user: { select: { email: true } } } });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  const session = await client.checkout.sessions.create({
    mode: 'payment',
    customer_email: order.user.email || undefined,
    line_items: [
      ...order.items.map((item) => ({ quantity: item.quantity, price_data: { currency: 'inr', unit_amount: item.price * 100, product_data: { name: item.name, description: item.unit } } })),
      ...(order.deliveryFee ? [{ quantity: 1, price_data: { currency: 'inr', unit_amount: order.deliveryFee * 100, product_data: { name: 'Delivery' } } }] : []),
    ],
    metadata: { orderId: order.id, userId: req.user!.id },
    success_url: `${process.env.CLIENT_ORIGIN || 'http://localhost:5173'}/orders?payment=success&order=${order.id}`,
    cancel_url: `${process.env.CLIENT_ORIGIN || 'http://localhost:5173'}/checkout?payment=cancelled&order=${order.id}`,
  });
  await prisma.payment.update({ where: { orderId: order.id }, data: { provider: 'STRIPE', providerReference: session.id, metadata: { checkoutUrl: session.url } } });
  return res.json({ url: session.url, sessionId: session.id });
}));

paymentRouter.post('/razorpay/order', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ orderId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Select an order first.' });
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) return res.status(503).json({ error: 'UPI and card payments are not configured. Choose cash on delivery for this demo.' });
  const order = await prisma.order.findFirst({ where: { id: parsed.data.orderId, userId: req.user!.id, paymentMethod: 'RAZORPAY' } });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  const gateway = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
  const providerOrder = await gateway.orders.create({ amount: order.total * 100, currency: 'INR', receipt: order.orderNumber, notes: { orderId: order.id } });
  await prisma.payment.update({ where: { orderId: order.id }, data: { provider: 'RAZORPAY', providerReference: providerOrder.id } });
  return res.json({ keyId: process.env.RAZORPAY_KEY_ID, providerOrder });
}));

paymentRouter.post('/razorpay/verify', asyncRoute(async (req: AuthRequest, res) => {
  const parsed = z.object({ orderId: z.string(), razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'The payment details are incomplete.' });
  if (!process.env.RAZORPAY_KEY_SECRET) return res.status(503).json({ error: 'UPI and card payments are not configured.' });
  const order = await prisma.order.findFirst({ where: { id: parsed.data.orderId, userId: req.user!.id }, include: { payment: true } });
  if (!order || order.payment?.providerReference !== parsed.data.razorpay_order_id) return res.status(404).json({ error: 'Payment order not found.' });
  const signature = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${parsed.data.razorpay_order_id}|${parsed.data.razorpay_payment_id}`).digest('hex');
  const supplied = Buffer.from(parsed.data.razorpay_signature);
  const expected = Buffer.from(signature);
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return res.status(400).json({ error: 'Payment signature did not match.' });
  const updated = await markOrderPaid(order.id, parsed.data.razorpay_payment_id);
  return res.json({ order: updated });
}));

paymentWebhookRouter.post('/stripe/webhook', express.raw({ type: 'application/json' }), asyncRoute(async (req, res) => {
  const client = stripeClient();
  const signature = req.headers['stripe-signature'];
  if (!client || !process.env.STRIPE_WEBHOOK_SECRET || typeof signature !== 'string') return res.status(400).json({ error: 'Stripe webhook is not configured.' });
  let event: Stripe.Event;
  try { event = client.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET); }
  catch { return res.status(400).json({ error: 'Webhook signature did not match.' }); }
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    if (orderId && session.payment_status === 'paid') await markOrderPaid(orderId, session.id);
  }
  if (event.type === 'checkout.session.expired') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.orderId) await prisma.payment.updateMany({ where: { orderId: session.metadata.orderId, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
  }
  return res.json({ received: true });
}));
