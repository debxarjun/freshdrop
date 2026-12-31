import { useEffect, useState } from 'react';
import { ArrowRight, Clock3, PackageCheck, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { readDemoOrders } from '../lib/localOrders';
import type { Order } from '../types';
import { useAuth } from '../state/auth';

const label: Record<string,string> = { PENDING:'Payment pending', CONFIRMED:'Order confirmed', PREPARING:'Being packed', PICKED_UP:'Picked up', OUT_FOR_DELIVERY:'On the way', DELIVERED:'Delivered', CANCELLED:'Cancelled' };
export default function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>(readDemoOrders());
  const [loading, setLoading] = useState(Boolean(user));
  useEffect(() => {
    if (!user) return;
    api<{orders:Order[]}>('/orders').then(({orders: rows}) => setOrders(rows)).catch(() => setOrders(readDemoOrders())).finally(() => setLoading(false));
  }, [user?.id]);
  async function reorder(order: Order) {
    if (order.id.startsWith('demo-')) { setOrders(readDemoOrders()); return; }
    await api(`/orders/${order.id}/reorder`, { method:'POST' });
    window.location.assign('/cart');
  }
  return <div className="page-wrap orders-page"><div className="breadcrumb"><Link to="/">Home</Link><span>/</span> My orders</div><div className="section-head"><div><span className="eyebrow"><i /> THE GOOD STUFF, IN MOTION</span><h1>Your orders <em>are right here.</em></h1><p>Every basket, every little delivery.</p></div><Link to="/shop" className="button button-dark">Shop again <ArrowRight size={14} /></Link></div>{loading ? <div className="loading-panel"><span className="loading-dot" /> Gathering your orders…</div> : orders.length ? <div className="order-list">{orders.map((order) => <article className="order-card" key={order.id}><div className="order-card-top"><div className="order-card-number"><span className="order-icon"><PackageCheck size={18} /></span><span><b>{order.orderNumber}</b><small>{new Date(order.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</small></span></div><span className={`status-pill status-${order.status.toLowerCase()}`}><i /> {label[order.status] || order.status}</span></div><div className="order-card-items">{order.items.map((item) => <span key={item.id}>{item.quantity}× {item.name}</span>)}</div><div className="order-card-bottom"><span>{order.address?.line1 || 'Bandra West, Mumbai'}</span><strong>₹{order.total}</strong><div className="order-card-actions">{order.status !== 'CANCELLED' ? <Link to={`/track/${order.id}`} className="order-action">Track order <ArrowRight size={13} /></Link> : null}<button className="order-action" onClick={() => void reorder(order)}><RotateCcw size={12} /> Buy again</button></div></div></article>)}</div> : <div className="empty-state"><div className="empty-bag"><Clock3 size={25} /></div><h2>No orders yet.</h2><p>Your next good thing is just around the corner.</p><Link to="/shop" className="button button-dark">Browse the market <ArrowRight size={14} /></Link></div>}</div>;
}
