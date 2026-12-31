import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, CreditCard, MapPin, Minus, PackageCheck, Plus, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { createDemoOrder } from '../lib/localOrders';
import type { Address, Order } from '../types';
import { useAuth } from '../state/auth';
import { useCart } from '../state/cart';

export function CartPage() {
  const cart = useCart();
  return <div className="page-wrap cart-page"><div className="breadcrumb"><Link to="/">Home</Link><span>/</span> Your bag</div><div className="section-head"><div><span className="eyebrow"><i /> YOUR GOOD STUFF</span><h1>Your bag <em>({cart.count})</em></h1></div><Link className="text-link" to="/shop"><ArrowLeft size={13} /> Keep shopping</Link></div>{cart.items.length ? <div className="cart-layout"><div className="cart-list">{cart.items.map(({ product, quantity }) => <article className="cart-row" key={product.id}><div className="cart-row-image" style={{ backgroundImage: product.imageUrl ? `url("${product.imageUrl}")` : undefined }} /><div className="cart-row-details"><b>{product.name}</b><span>{product.unit}</span><div className="cart-row-controls"><div className="quantity-stepper"><button aria-label="Decrease quantity" onClick={() => cart.setQuantity(product.id, quantity - 1)}><Minus size={13} /></button><b>{quantity}</b><button aria-label="Increase quantity" onClick={() => cart.add(product)}><Plus size={13} /></button></div><button className="remove-button" onClick={() => cart.setQuantity(product.id, 0)}><Trash2 size={12} /> Remove</button></div></div><strong>₹{product.price * quantity}</strong></article>)}<div className="cart-note"><span>✳</span> A little extra love is packed into every order.</div></div><aside className="order-summary"><span className="eyebrow"><i /> YOUR TOTAL</span><h2>Just the good stuff.</h2><div className="summary-line"><span>Subtotal · {cart.count} items</span><b>₹{cart.subtotal}</b></div><div className="summary-line"><span>Delivery</span><b className={cart.deliveryFee === 0 ? 'green-text' : ''}>{cart.deliveryFee ? `₹${cart.deliveryFee}` : 'On us ✳'}</b></div><div className="free-delivery-tip"><span>✳</span>{cart.subtotal >= 499 ? 'Lovely — delivery is on us.' : `Add ₹${499 - cart.subtotal} for free delivery.`}</div><div className="summary-total"><span>Total</span><strong>₹{cart.total}</strong></div><Link to="/checkout" className="button button-dark summary-button">Continue to checkout <ArrowRight size={14} /></Link><div className="secure-caption"><ShieldCheck size={13} /> Secure checkout · No surprises</div></aside></div> : <div className="empty-state"><div className="empty-bag"><ShoppingBag size={24} /></div><h2>Your bag's feeling light.</h2><p>Add something lovely to get started.</p><Link to="/shop" className="button button-dark">Browse the market <ArrowRight size={14} /></Link></div>}</div>;
}

const blankAddress = { label: 'Home', line1: '', line2: '', landmark: '', city: 'Mumbai', state: 'Maharashtra', postalCode: '', isDefault: true };
type PaymentMethod = 'COD' | 'STRIPE' | 'RAZORPAY';

export function CheckoutPage() {
  const cart = useCart();
  const auth = useAuth();
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState('');
  const [address, setAddress] = useState(blankAddress);
  const [payment, setPayment] = useState<PaymentMethod>('COD');
  const [slot, setSlot] = useState('As soon as possible · 12–20 min');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { if (!auth.user) return; api<{addresses:Address[]}>('/addresses').then(({ addresses: list }) => { setAddresses(list); setAddressId(list.find((item) => item.isDefault)?.id || list[0]?.id || ''); }).catch(() => setAddresses([])); }, [auth.user?.id]);
  const selectedAddress = useMemo(() => addresses.find((item) => item.id === addressId), [addresses, addressId]);

  async function placeOrder(event: FormEvent) {
    event.preventDefault(); setError('');
    if (!cart.items.length) { setError('Your bag is empty.'); return; }
    setBusy(true);
    try {
      let order: Order;
      let deliveryCode = '123456';
      if (auth.user) {
        let finalAddressId = addressId;
        if (!finalAddressId) {
          if (address.line1.trim().length < 4 || address.postalCode.trim().length < 4) throw new Error('Add a delivery address before placing the order.');
          const saved = await api<{address:Address}>('/addresses', { method: 'POST', body: JSON.stringify(address) });
          finalAddressId = saved.address.id;
        }
        await api('/cart', { method: 'DELETE' });
        for (const item of cart.items) await api('/cart/items', { method: 'POST', body: JSON.stringify({ productId: item.product.id, quantity: item.quantity }) });
        const result = await api<{order:Order; deliveryCode:string}>('/orders', { method: 'POST', body: JSON.stringify({ addressId: finalAddressId, paymentMethod: payment, requestedSlot: slot, deliveryNotes: note }) });
        order = result.order;
        deliveryCode = result.deliveryCode;
        if (payment === 'STRIPE') {
          const session = await api<{url:string}>('/payments/stripe/session', { method:'POST', body: JSON.stringify({ orderId: order.id }) });
          window.location.assign(session.url);
          return;
        }
        if (payment === 'RAZORPAY') {
          const razor = await api<{keyId:string; providerOrder:{id:string; amount:number; currency:string}}>('/payments/razorpay/order', { method:'POST', body: JSON.stringify({ orderId: order.id }) });
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          document.body.appendChild(script);
          await new Promise<void>((resolve, reject) => { script.onload = () => resolve(); script.onerror = () => reject(new Error('Could not load Razorpay checkout.')); });
          const Constructor = (window as Window & { Razorpay?: new (options: Record<string, unknown>) => { open: () => void } }).Razorpay;
          if (!Constructor) throw new Error('Razorpay checkout did not load.');
          const checkout = new Constructor({ key: razor.keyId, amount: razor.providerOrder.amount, currency: razor.providerOrder.currency, order_id: razor.providerOrder.id, name: 'Freshdrop', description: `Order ${order.orderNumber}`, handler: async (result: Record<string,string>) => { await api('/payments/razorpay/verify', { method:'POST', body: JSON.stringify({ orderId: order.id, ...result }) }); cart.clear(); navigate(`/track/${order.id}`); }, modal: { ondismiss: () => setBusy(false) } });
          checkout.open();
          return;
        }
      } else {
        if (payment !== 'COD') throw new Error('Online payments require a signed-in account. Sign in or choose cash on delivery.');
        const demo = createDemoOrder({ items: cart.items, address: { id: 'demo-home', label: 'Home', line1: address.line1 || '22, Pali Hill', line2: address.line2 || 'Bandra West', city: address.city || 'Mumbai', state: address.state || 'Maharashtra', postalCode: address.postalCode || '400050', isDefault: true }, paymentMethod: payment, subtotal: cart.subtotal, deliveryFee: cart.deliveryFee });
        order = demo;
        deliveryCode = demo.deliveryCode;
      }
      localStorage.setItem(`freshdrop-code:${order.id}`, deliveryCode);
      cart.clear();
      navigate(`/track/${order.id}`);
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 401 ? 'Your session expired. Sign in again to finish checkout.' : reason instanceof Error ? reason.message : 'We could not place that order.');
    } finally { setBusy(false); }
  }

  if (!cart.items.length) return <div className="page-wrap empty-state"><PackageCheck size={32} /><h1>Your bag is ready for a fresh start.</h1><Link className="button button-dark" to="/shop">Browse the market <ArrowRight size={14} /></Link></div>;
  return <div className="page-wrap checkout-page"><div className="breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/cart">Your bag</Link><span>/</span> Checkout</div><div className="checkout-title"><span className="eyebrow"><i /> ONE LAST THING</span><h1>Make it <em>yours.</em></h1><p>All that good stuff is almost at your door.</p></div><div className="checkout-layout"><form className="checkout-form" onSubmit={placeOrder}><section className="checkout-panel"><div className="checkout-section-title"><span className="step-number">1</span><div><h2>Where should we drop it?</h2><p>At your door in about 12–20 minutes.</p></div></div>{auth.user && addresses.length ? <><div className="saved-addresses">{addresses.map((item) => <label className={`saved-address ${item.id === addressId ? 'selected' : ''}`} key={item.id}><input type="radio" name="address" checked={item.id === addressId} onChange={() => setAddressId(item.id)} /><MapPin size={16} /><span><b>{item.label}</b><small>{item.line1}{item.line2 ? `, ${item.line2}` : ''} · {item.city} {item.postalCode}</small></span><i /></label>)}</div><button className="link-button" type="button" onClick={() => setAddressId('')}>+ Add a different address</button>{!selectedAddress ? <div className="address-fields"><AddressFields address={address} setAddress={setAddress} /></div> : null}</> : <div className="address-fields"><AddressFields address={address} setAddress={setAddress} />{!auth.user ? <p className="form-hint">Checking out as a guest uses a local demo order. <Link to="/login?next=/checkout">Sign in</Link> to save addresses and sync orders.</p> : null}</div>}<label className="field-label slot-label">Delivery time<select value={slot} onChange={(event) => setSlot(event.target.value)}><option>As soon as possible · 12–20 min</option><option>Today, 6:00–7:00 PM</option><option>Today, 7:00–8:00 PM</option><option>Tomorrow, 9:00–10:00 AM</option></select></label><label className="field-label slot-label">Delivery notes <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Gate code, landmark, or a little note…" /></label></section>
    <section className="checkout-panel"><div className="checkout-section-title"><span className="step-number">2</span><div><h2>Pick your payment</h2><p>Choose what works for you.</p></div></div><div className="payment-choice-list"><label className={`payment-choice ${payment === 'COD' ? 'selected' : ''}`}><input type="radio" checked={payment === 'COD'} onChange={() => setPayment('COD')} /><span className="payment-choice-icon cash-icon">₹</span><span><b>Cash on delivery</b><small>Pay when the good stuff arrives</small></span><i /></label><label className={`payment-choice ${payment === 'RAZORPAY' ? 'selected' : ''}`}><input type="radio" checked={payment === 'RAZORPAY'} onChange={() => setPayment('RAZORPAY')} /><span className="payment-choice-icon upi-icon">UPI</span><span><b>UPI, cards & netbanking</b><small>Razorpay secure checkout · Add keys to activate</small></span><i /></label><label className={`payment-choice ${payment === 'STRIPE' ? 'selected' : ''}`}><input type="radio" checked={payment === 'STRIPE'} onChange={() => setPayment('STRIPE')} /><span className="payment-choice-icon card-icon"><CreditCard size={16} /></span><span><b>Pay by card</b><small>Stripe secure checkout · Add keys to activate</small></span><i /></label></div></section>{error ? <div className="form-error">{error}</div> : null}<button className="button button-dark place-order-button" disabled={busy}>{busy ? 'Getting it ready…' : `Place your order · ₹${cart.total}`} <ArrowRight size={15} /></button><div className="secure-caption"><ShieldCheck size={13} /> A smooth, secure checkout · No surprises</div></form><aside className="order-summary checkout-summary-card"><span className="eyebrow"><i /> YOUR GOOD STUFF</span><h2>In your basket.</h2><div className="checkout-items">{cart.items.map(({ product, quantity }) => <div className="checkout-item" key={product.id}><span>{quantity}×</span><span>{product.name}<small>{product.unit}</small></span><b>₹{product.price * quantity}</b></div>)}</div><div className="summary-line"><span>Subtotal</span><b>₹{cart.subtotal}</b></div><div className="summary-line"><span>Delivery</span><b className={cart.deliveryFee === 0 ? 'green-text' : ''}>{cart.deliveryFee ? `₹${cart.deliveryFee}` : 'On us ✳'}</b></div><div className="summary-total"><span>Total</span><strong>₹{cart.total}</strong></div><div className="free-delivery-tip"><Check size={14} /> Your basket is packed with care.</div></aside></div></div>;
}

function AddressFields({ address, setAddress }: { address: typeof blankAddress; setAddress: (next: typeof blankAddress) => void }) {
  type AddressTextField = Exclude<keyof typeof blankAddress, 'isDefault'>;
  const fields: Array<[AddressTextField, string, boolean]> = [['line1','Street address',true],['line2','Apartment / suite',false],['city','City',true],['state','State',true],['postalCode','Postal code',true]];
  return <div className="address-grid">{fields.map(([key,label,required]) => <label className={key === 'line1' || key === 'line2' ? 'span-two' : ''} key={key}>{label}<input value={address[key]} onChange={(event) => setAddress({ ...address, [key]: event.target.value })} required={required} /></label>)}</div>;
}
