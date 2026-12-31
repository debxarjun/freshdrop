import L from 'leaflet';
import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet';
import { ArrowLeft, Bike, Check, Headphones, MapPin, PackageCheck, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { api, SOCKET_URL } from '../lib/api';
import { readDemoOrders, type DemoOrder } from '../lib/localOrders';
import type { Order, OrderStatus } from '../types';
import { useAuth } from '../state/auth';

const steps: Array<{ status:OrderStatus; title:string; detail:string }> = [
  { status:'CONFIRMED', title:'Order placed', detail:'Your good things are confirmed.' },
  { status:'PREPARING', title:'Picking your fresh things', detail:'A little care goes into every bag.' },
  { status:'PICKED_UP', title:'Your rider picked it up', detail:'Your basket is in good hands.' },
  { status:'OUT_FOR_DELIVERY', title:'On the way to you', detail:'Your delivery is just around the corner.' },
  { status:'DELIVERED', title:'Delivered with a smile', detail:'Hope it makes your day.' },
];
const statusIndex: Record<OrderStatus,number> = { PENDING:0, CONFIRMED:0, PREPARING:1, PICKED_UP:2, OUT_FOR_DELIVERY:3, DELIVERED:4, CANCELLED:-1 };
function MapFit({ points }: { points: L.LatLngTuple[] }) { const map = useMap(); useEffect(() => { if (points.length > 1) map.fitBounds(points, { padding:[32,32] }); }, [map, points]); return null; }

export default function TrackingPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const [order, setOrder] = useState<Order | null>(() => readDemoOrders().find((item) => item.id === id) || null);
  const [deliveryCode] = useState(() => localStorage.getItem(`freshdrop-code:${id}`) || (readDemoOrders().find((item) => item.id === id) as DemoOrder | undefined)?.deliveryCode || '');
  const [error, setError] = useState('');
  const destination: L.LatLngTuple = [order?.address && 'latitude' in order.address && typeof order.address.latitude === 'number' ? order.address.latitude : 19.0596, order?.address && 'longitude' in order.address && typeof order.address.longitude === 'number' ? order.address.longitude : 72.8295];
  const rider = order?.assignment?.partner;
  const riderPoint: L.LatLngTuple | null = rider?.latitude != null && rider?.longitude != null ? [rider.latitude, rider.longitude] : null;
  const points = riderPoint ? [riderPoint, destination] : [destination];
  const currentIndex = order ? statusIndex[order.status] : 0;

  useEffect(() => {
    if (!id || id.startsWith('demo-')) return;
    let alive = true;
    const load = () => api<{order:Order}>(`/orders/${id}/track`).then(({order:next}) => { if (alive) setOrder(next); }).catch((reason) => { if (alive) setError(reason instanceof Error ? reason.message : 'We could not load this order.'); });
    void load();
    const timer = window.setInterval(() => { void load(); }, 10000);
    let socket: ReturnType<typeof import('socket.io-client').io> | undefined;
    if (user && SOCKET_URL) {
      void import('socket.io-client').then(({io}) => {
        if (!alive) return;
        socket = io(SOCKET_URL, { auth:{ token:localStorage.getItem('freshdrop-token') }, transports:['websocket'] });
        socket.on('connect', () => socket?.emit('order:join', id));
        socket.on('order:status_updated', (event:Partial<Order>) => { if (event.status) void load(); });
        socket.on('delivery:location_updated', () => { void load(); });
      });
    }
    return () => { alive = false; window.clearInterval(timer); socket?.disconnect(); };
  }, [id, user?.id]);

  if (!order) return <div className="page-wrap empty-state"><PackageCheck size={30} /><h1>{error || 'Finding your order…'}</h1><p>Sign in to see orders tied to your account.</p><Link className="button button-dark" to="/orders">My orders <ArrowLeft size={14} /></Link></div>;
  const current = steps[Math.max(0, currentIndex)] || steps[0];
  return <div className="page-wrap tracking-page"><div className="breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/orders">My orders</Link><span>/</span> {order.orderNumber}</div><div className="tracking-layout"><section className="tracking-main"><div className="tracking-intro"><span className="tracking-spark">✳</span><span className="eyebrow"><i /> THE GOOD STUFF IS MOVING</span><h1>{order.status === 'DELIVERED' ? 'Delivered with a' : 'Your order is'}<br /><em>{order.status === 'DELIVERED' ? 'little extra.' : 'on its way.'}</em></h1><p>Order <b>{order.orderNumber}</b> · <span>{order.status === 'DELIVERED' ? 'Just delivered' : 'About 12–20 min'}</span></p></div><div className="tracking-map"><MapContainer center={destination} zoom={14} scrollWheelZoom={false} zoomControl={false} className="leaflet-map"><TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><MapFit points={points} />{riderPoint ? <Polyline positions={points} pathOptions={{ color:'#5d8d4b', weight:3, dashArray:'6 7' }} /> : null}<CircleMarker center={destination} radius={9} pathOptions={{ color:'#578044', weight:3, fillColor:'#eff6df', fillOpacity:1 }} /><CircleMarker center={riderPoint || [19.0548,72.8351]} radius={8} pathOptions={{ color:'#173d2c', weight:3, fillColor:'#d4ee8f', fillOpacity:1 }} /></MapContainer><div className="map-corner-label"><span>↗</span> {riderPoint ? 'Rider location is live' : 'A little map to your door'}</div></div><div className="tracking-current"><span className="tracking-current-icon"><Check size={14} /></span><div><b>{current.title}</b><small>{current.detail}</small></div><span className="live-label"><i /> LIVE</span></div><div className="timeline">{steps.map((step,index) => <div className={`timeline-row ${index < currentIndex ? 'done' : ''} ${index === currentIndex ? 'current' : ''}`} key={step.status}><i>{index < currentIndex ? <Check size={11} /> : index + 1}</i><span><b>{step.title}</b><small>{index < currentIndex ? 'Done' : index === currentIndex ? 'In progress' : step.detail}</small></span></div>)}</div></section><aside className="tracking-side"><div className="delivery-code-card"><span className="eyebrow"><i /> YOUR DELIVERY CODE</span><h2>A little secret for the doorstep.</h2><p>Share this with your rider when the good stuff arrives.</p><strong>{deliveryCode || '— — — — — —'}</strong><small>Only share it when your order is at your door.</small></div><div className="tracking-address-card"><span className="address-card-icon"><MapPin size={17} /></span><div><span className="eyebrow"><i /> DROPPING OFF AT</span><b>{order.address?.label || 'Home'}</b><p>{order.address?.line1 || '22, Pali Hill'}, {order.address?.line2 || 'Bandra West'}<br />{order.address?.city || 'Mumbai'} {order.address?.postalCode || '400050'}</p></div></div><div className="tracking-rider-card"><div className="rider-avatar"><Bike size={19} /></div><div><span className="eyebrow"><i /> YOUR RIDER</span><b>{rider?.user?.name || 'Finding your rider'}</b><small>{rider?.user?.phone || 'We’ll update you as soon as they’re assigned.'}</small></div><a href="tel:+912255501234" aria-label="Contact Freshdrop support"><Headphones size={16} /></a></div><div className="tracking-safety"><ShieldCheck size={15} /> Your order is packed with care and sealed with a smile.</div></aside></div></div>;
}
