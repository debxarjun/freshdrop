import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { Server as SocketServer } from 'socket.io';
import { serve } from 'inngest/express';
import { UserRole } from '@prisma/client';
import { prisma } from './config/prisma';
import { closeRedis } from './config/redis';
import { inngest, orderCreated } from './config/inngest';
import { authRouter } from './routes/auth';
import { catalogRouter } from './routes/catalog';
import { addressRouter } from './routes/addresses';
import { cartRouter } from './routes/cart';
import { orderRouter, adminOrderRouter } from './routes/orders';
import { paymentRouter, paymentWebhookRouter } from './routes/payments';
import { adminRouter } from './routes/admin';
import { deliveryRouter } from './routes/delivery';
import { reviewRouter } from './routes/reviews';
import { notificationRouter } from './routes/notifications';
import { uploadRouter } from './routes/upload';
import { setSocketServer } from './realtime';
import jwt from 'jsonwebtoken';

const app = express();
const server = process.env.VERCEL === '1' ? null : http.createServer(app);
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const io = server ? new SocketServer(server, { cors: { origin: clientOrigin.split(',').map((origin) => origin.trim()), credentials: true }, transports: ['websocket', 'polling'] }) : null;
if (io) setSocketServer(io);

app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: clientOrigin.split(',').map((origin) => origin.trim()), credentials: true }));
app.use(cookieParser());
app.use('/api/payments', paymentWebhookRouter);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Try again in a few minutes.' } });
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'freshdrop-api', timestamp: new Date().toISOString() }));
app.use('/api/auth', authLimiter, authRouter);
app.use('/api', catalogRouter);
app.use('/api/addresses', addressRouter);
app.use('/api/cart', cartRouter);
app.use('/api/orders', orderRouter);
app.use('/api/admin/orders', adminOrderRouter);
app.use('/api/admin', adminRouter);
app.use('/api/delivery', deliveryRouter);
app.use('/api/payments', paymentRouter);
app.use('/api/reviews', reviewRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/uploads', uploadRouter);
app.use('/api/inngest', serve({ client: inngest, functions: [orderCreated] }));

if (io) {
io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token || !process.env.JWT_SECRET) return next(new Error('Sign in to receive live updates.'));
  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET) as jwt.JwtPayload;
    if (typeof claims.sub !== 'string' || typeof claims.role !== 'string') return next(new Error('Invalid live session.'));
    socket.data.user = { id: claims.sub, role: claims.role as UserRole };
    return next();
  } catch { return next(new Error('Your live session has expired.')); }
});
}

if (io) io.on('connection', (socket) => {
  const user = socket.data.user as { id: string; role: UserRole };
  void socket.join(`user:${user.id}`);
  if (user.role === UserRole.ADMIN) void socket.join('role:ADMIN');
  socket.on('order:join', async (orderId: unknown, acknowledge?: (result: { ok: boolean; error?: string }) => void) => {
    if (typeof orderId !== 'string') return acknowledge?.({ ok: false, error: 'Invalid order.' });
    const allowed = user.role === UserRole.ADMIN
      ? await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } })
      : await prisma.order.findFirst({ where: { id: orderId, OR: [{ userId: user.id }, { assignment: { partner: { userId: user.id } } }] }, select: { id: true } });
    if (!allowed) return acknowledge?.({ ok: false, error: 'You cannot view this order.' });
    await socket.join(`order:${orderId}`);
    return acknowledge?.({ ok: true });
  });
  socket.on('delivery:location', async (payload: { orderId?: string; latitude?: number; longitude?: number }, acknowledge?: (result: { ok: boolean; error?: string }) => void) => {
    if (user.role !== UserRole.DELIVERY || !payload.orderId || typeof payload.latitude !== 'number' || typeof payload.longitude !== 'number' || Math.abs(payload.latitude) > 90 || Math.abs(payload.longitude) > 180) return acknowledge?.({ ok: false, error: 'Invalid delivery location.' });
    const assignment = await prisma.deliveryAssignment.findFirst({ where: { orderId: payload.orderId, partner: { userId: user.id }, status: { in: ['ACCEPTED', 'PICKED_UP', 'OUT_FOR_DELIVERY'] } }, include: { order: { select: { userId: true } } } });
    if (!assignment) return acknowledge?.({ ok: false, error: 'No active assignment for this order.' });
    const partner = await prisma.deliveryPartner.update({ where: { userId: user.id }, data: { latitude: payload.latitude, longitude: payload.longitude, lastSeenAt: new Date() } });
    const data = { orderId: payload.orderId, latitude: partner.latitude, longitude: partner.longitude, updatedAt: partner.lastSeenAt };
    io.to(`order:${payload.orderId}`).emit('delivery:location_updated', data);
    io.to(`user:${assignment.order.userId}`).emit('delivery:location_updated', data);
    return acknowledge?.({ ok: true });
  });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof Error && error.name === 'MulterError') return res.status(400).json({ error: 'The image is too large or could not be read.' });
  if (process.env.NODE_ENV !== 'production') console.error(error);
  return res.status(500).json({ error: error instanceof Error ? error.message : 'Something went wrong.' });
});

export { app };
export default app;

if (server) {
  const localServer = server;
  const port = Number(process.env.PORT || 3001);
  localServer.listen(port, () => console.log(`Freshdrop API listening on http://localhost:${port}`));
  async function shutdown() {
    io?.close();
    localServer.close();
    await Promise.allSettled([prisma.$disconnect(), closeRedis()]);
    process.exit(0);
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
