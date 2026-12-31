import { Inngest } from 'inngest';
import { prisma } from './prisma';

export const inngest = new Inngest({ id: 'freshdrop' });

export const orderCreated = inngest.createFunction(
  { id: 'freshdrop-order-created', retries: 2 },
  { event: 'freshdrop/order.created' },
  async ({ event, step }) => {
    const order = event.data as { orderId: string; userId: string; orderNumber: string };
    await step.run('record-order-notification', async () => {
      await prisma.notification.create({
        data: {
          userId: order.userId,
          title: 'We have your order',
          body: `Order ${order.orderNumber} is confirmed and getting packed with care.`,
          kind: 'ORDER',
          data: { orderId: order.orderId },
        },
      });
      return { notified: true };
    });
  },
);
