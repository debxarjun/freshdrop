import type { Order, Product } from '../types';

export type DemoOrder = Order & { deliveryCode: string; isDemo: true };
const key = 'freshdrop-demo-orders';
export function readDemoOrders(): DemoOrder[] {
  try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value as DemoOrder[] : []; } catch { return []; }
}
export function createDemoOrder(input: { items: Array<{product:Product; quantity:number}>; address: Order['address']; paymentMethod: string; subtotal: number; deliveryFee: number }): DemoOrder {
  const order: DemoOrder = {
    id: `demo-${Date.now()}`,
    orderNumber: `FD-DEMO-${String(Math.floor(Math.random() * 9000) + 1000)}`,
    status: 'CONFIRMED', paymentStatus: 'PENDING', paymentMethod: input.paymentMethod,
    subtotal: input.subtotal, deliveryFee: input.deliveryFee, total: input.subtotal + input.deliveryFee,
    createdAt: new Date().toISOString(), address: input.address,
    items: input.items.map(({ product, quantity }, index) => ({ id: `${product.id}-${index}`, name: product.name, unit: product.unit, price: product.price, quantity })),
    statusHistory: [{ id: 'placed', status: 'CONFIRMED', note: 'Order placed', createdAt: new Date().toISOString() }],
    deliveryCode: '123456', isDemo: true,
  };
  localStorage.setItem(key, JSON.stringify([order, ...readDemoOrders()]));
  return order;
}

