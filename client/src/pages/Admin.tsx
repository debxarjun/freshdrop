import { useEffect, useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, ArrowRight, Boxes, ClipboardList, PackagePlus, RefreshCw, ShieldCheck, Truck, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import type { Order, Product } from '../types';

type Tab = 'overview' | 'products' | 'orders' | 'inventory' | 'delivery' | 'customers';
type Partner = { id:string; vehicle?:string; isOnline:boolean; user:{id:string;name:string;phone?:string|null}; assignments:Array<{order:{id:string;orderNumber:string;status:string;total:number}}> };
const tabs: Array<{id:Tab;label:string;icon:typeof Activity}> = [['overview','Overview',Activity],['products','Products',Boxes],['orders','Orders',ClipboardList],['inventory','Inventory',AlertTriangle],['delivery','Delivery team',Truck],['customers','Customers',Users]].map(([id,label,icon]) => ({id:id as Tab,label:label as string,icon:icon as typeof Activity}));

export default function AdminPage() {
  const [active, setActive] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [notice, setNotice] = useState('');
  const [newProduct, setNewProduct] = useState({ name:'', categoryId:'', unit:'1 piece', price:'', stock:'', imageUrl:'', isDeal:false });
  const [adjustment, setAdjustment] = useState<Record<string,{value:string;reason:string}>>({});
  const [partnerForm, setPartnerForm] = useState({name:'',phone:'',vehicle:'Bicycle'});
  const [assignment, setAssignment] = useState({orderId:'',partnerId:''});
  async function load() {
    setLoading(true); setNotice('');
    const endpoint:Record<Tab,string> = { overview:'/admin/dashboard', products:'/admin/products', orders:'/admin/orders', inventory:'/admin/products', delivery:'/admin/delivery/partners', customers:'/admin/customers' };
    try {
      const [main, extra] = await Promise.all([
        api<Record<string,unknown>>(endpoint[active]),
        active === 'products' ? api<{categories:unknown[]}>('/categories') : active === 'delivery' ? api<{orders:Order[]}>('/admin/orders') : Promise.resolve({}),
      ]);
      setData({ ...main, ...extra });
    }
    catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Could not load that view.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [active]);

  async function createProduct(event:FormEvent) {
    event.preventDefault(); setNotice('');
    try { await api('/admin/products',{method:'POST',body:JSON.stringify({...newProduct,price:Number(newProduct.price),stock:Number(newProduct.stock),imageUrl:newProduct.imageUrl||undefined})}); setNewProduct({name:'',categoryId:'',unit:'1 piece',price:'',stock:'',imageUrl:'',isDeal:false}); setNotice('Product added to the market.'); await load(); }
    catch (reason) { setNotice(reason instanceof Error?reason.message:'Could not save that product.'); }
  }
  async function updateStatus(orderId:string,status:string) {
    try { await api(`/admin/orders/${orderId}/status`,{method:'PATCH',body:JSON.stringify({status})}); setNotice('Order status updated.'); await load(); }
    catch (reason) { setNotice(reason instanceof Error?reason.message:'Could not update the order.'); }
  }
  async function adjustStock(productId:string) {
    const value=adjustment[productId]; if(!value?.value||value.reason.trim().length<3){setNotice('Add a stock amount and an adjustment reason.');return;}
    try { await api(`/admin/inventory/${productId}`,{method:'PATCH',body:JSON.stringify({adjustment:Number(value.value),reason:value.reason})}); setNotice('Inventory updated with an audit note.'); await load(); }
    catch(reason){setNotice(reason instanceof Error?reason.message:'Could not update inventory.');}
  }
  async function addPartner(event:FormEvent) {
    event.preventDefault(); try{await api('/admin/delivery/partners',{method:'POST',body:JSON.stringify(partnerForm)});setPartnerForm({name:'',phone:'',vehicle:'Bicycle'});setNotice('Delivery partner added.');await load();}catch(reason){setNotice(reason instanceof Error?reason.message:'Could not add that partner.');}
  }
  async function assignOrder(event:FormEvent) {
    event.preventDefault(); try{await api('/admin/delivery/assign',{method:'POST',body:JSON.stringify(assignment)});setNotice('Order assigned to a delivery partner.');await load();}catch(reason){setNotice(reason instanceof Error?reason.message:'Could not assign that order.');}
  }

  const metrics = data.metrics as Record<string,number>|undefined;
  const products = (data.products as Product[]|undefined)||[];
  const orders = (data.orders as Order[]|undefined)||[];
  const recentOrders = (data.recentOrders as Order[]|undefined)||[];
  const partners = (data.partners as Partner[]|undefined)||[];
  const customers = (data.customers as Array<{id:string;name:string;email?:string|null;phone?:string|null;isActive:boolean;_count:{orders:number}}> | undefined)||[];
  const categories = Array.isArray(data.categories) ? data.categories as Array<{id:string;name:string}> : [];

  return <div className="page-wrap admin-page"><div className="breadcrumb"><Link to="/">Freshdrop</Link><span>/</span> Admin</div><div className="admin-shell"><aside className="admin-sidebar"><div className="admin-sidebar-title"><span className="admin-mark"><ShieldCheck size={17} /></span><div><b>Freshdrop</b><small>ADMIN WORKSPACE</small></div></div><div className="admin-sidebar-label">OPERATIONS</div>{tabs.map(({id,label:tabLabel,icon:Icon})=><button className={active===id?'active':''} key={id} onClick={()=>setActive(id)}><Icon size={15}/>{tabLabel}{id==='orders'&&metrics?.pendingOrders?<b>{metrics.pendingOrders}</b>:null}</button>)}<div className="admin-sidebar-bottom"><span className="live-indicator"><i/> All systems ready</span><Link to="/">← Back to storefront</Link></div></aside><section className="admin-content"><div className="admin-topline"><div><span className="eyebrow"><i/> STORE OPERATIONS</span><h1>{tabs.find((item)=>item.id===active)?.label}</h1></div><button className="admin-refresh" onClick={()=>void load()}><RefreshCw size={14}/> Refresh data</button></div>{notice?<div className="admin-notice">{notice}</div>:null}{loading?<div className="loading-panel"><span className="loading-dot"/> Loading the good stuff…</div>:null}
    {!loading&&active==='overview'?<><div className="metric-grid"><Metric icon={ClipboardList} label="Orders today" value={metrics?.ordersToday??0}/><Metric icon={Activity} label="Needs a little attention" value={metrics?.pendingOrders??0}/><Metric icon={Boxes} label="Products in market" value={metrics?.products??0}/><Metric icon={AlertTriangle} label="Low stock alerts" value={metrics?.lowStock??0}/><Metric icon={Users} label="Neighbors" value={metrics?.customers??0}/><Metric icon={Wallet} label="Paid revenue" value={`₹${(metrics?.paidRevenue??0).toLocaleString('en-IN')}`}/></div><div className="panel admin-table-panel"><div className="panel-head"><div><span className="eyebrow"><i/> RECENT ACTIVITY</span><h2>New baskets</h2></div><button className="text-button" onClick={()=>setActive('orders')}>All orders <ArrowRight size={13}/></button></div><OrdersTable orders={recentOrders} onStatus={updateStatus}/></div></>:null}
    {!loading&&active==='products'?<div className="admin-two-col"><div className="panel"><div className="panel-head"><div><span className="eyebrow"><i/> CATALOGUE</span><h2>Market products</h2></div><span className="table-count">{products.length} products</span></div><ProductsTable products={products}/></div><form className="panel admin-form-panel" onSubmit={createProduct}><span className="eyebrow"><i/> ADD SOMETHING GOOD</span><h2>New product</h2><label>Product name<input value={newProduct.name} onChange={(e)=>setNewProduct({...newProduct,name:e.target.value})} required/></label><label>Category<select value={newProduct.categoryId} onChange={(e)=>setNewProduct({...newProduct,categoryId:e.target.value})} required><option value="">Choose an aisle</option>{categories.map((category)=><option value={category.id} key={category.id}>{category.name}</option>)}</select></label><div className="admin-form-row"><label>Price (₹)<input type="number" min="0" value={newProduct.price} onChange={(e)=>setNewProduct({...newProduct,price:e.target.value})} required/></label><label>Stock<input type="number" min="0" value={newProduct.stock} onChange={(e)=>setNewProduct({...newProduct,stock:e.target.value})} required/></label></div><label>Unit<input value={newProduct.unit} onChange={(e)=>setNewProduct({...newProduct,unit:e.target.value})}/></label><label>Image URL<input type="url" value={newProduct.imageUrl} onChange={(e)=>setNewProduct({...newProduct,imageUrl:e.target.value})}/></label><label className="check-line"><input type="checkbox" checked={newProduct.isDeal} onChange={(e)=>setNewProduct({...newProduct,isDeal:e.target.checked})}/> Mark as a deal</label><button className="button button-dark"><PackagePlus size={14}/> Add product</button><small>Image uploads can use the Cloudinary endpoint once keys are configured.</small></form></div>:null}
    {!loading&&active==='orders'?<div className="panel admin-table-panel"><div className="panel-head"><div><span className="eyebrow"><i/> FULFILLMENT</span><h2>All orders</h2></div><span className="table-count">{orders.length} recent orders</span></div><OrdersTable orders={orders} onStatus={updateStatus}/></div>:null}
    {!loading&&active==='inventory'?<div className="panel admin-table-panel"><div className="panel-head"><div><span className="eyebrow"><i/> STOCKROOM</span><h2>Inventory & low stock</h2></div></div><div className="inventory-list">{products.map((product)=>{const stock=product.inventory?.quantity??0;const value=adjustment[product.id]||{value:'',reason:''};return <div className="inventory-row" key={product.id}><div><b>{product.name}</b><small>{product.category?.name||product.unit}</small></div><span className={`stock-count ${stock<=5?'stock-low':''}`}>{stock} in stock</span><input type="number" placeholder="± qty" value={value.value} onChange={(e)=>setAdjustment({...adjustment,[product.id]:{...value,value:e.target.value}})}/><input placeholder="Reason for adjustment" value={value.reason} onChange={(e)=>setAdjustment({...adjustment,[product.id]:{...value,reason:e.target.value}})}/><button onClick={()=>void adjustStock(product.id)}>Update</button></div>;})}</div></div>:null}
    {!loading&&active==='delivery'?<div className="admin-two-col admin-delivery-layout"><div className="panel"><div className="panel-head"><div><span className="eyebrow"><i/> ON THE ROAD</span><h2>Delivery partners</h2></div></div><div className="partner-list">{partners.map((partner)=><div className="partner-row" key={partner.id}><span className="partner-avatar">{partner.user.name.slice(0,1)}</span><div><b>{partner.user.name}</b><small>{partner.user.phone||partner.vehicle||'Delivery partner'}</small></div><span className={`partner-online ${partner.isOnline?'':'offline'}`}><i/>{partner.isOnline?'Online':'Offline'}</span></div>)}</div><form className="inline-admin-form" onSubmit={addPartner}><h3>Add partner</h3><input placeholder="Name" value={partnerForm.name} onChange={(e)=>setPartnerForm({...partnerForm,name:e.target.value})} required/><input placeholder="Phone number" value={partnerForm.phone} onChange={(e)=>setPartnerForm({...partnerForm,phone:e.target.value})} required/><input placeholder="Vehicle" value={partnerForm.vehicle} onChange={(e)=>setPartnerForm({...partnerForm,vehicle:e.target.value})}/><button className="button button-dark">Add partner</button></form></div><div className="panel admin-form-panel"><span className="eyebrow"><i/> ROUTE A BASKET</span><h2>Assign an order</h2><form className="stacked-admin-form" onSubmit={assignOrder}><label>Order<select value={assignment.orderId} onChange={(e)=>setAssignment({...assignment,orderId:e.target.value})} required><option value="">Choose an order</option>{orders.filter((order)=>!['DELIVERED','CANCELLED'].includes(order.status)).map((order)=><option key={order.id} value={order.id}>{order.orderNumber} · ₹{order.total}</option>)}</select></label><label>Partner<select value={assignment.partnerId} onChange={(e)=>setAssignment({...assignment,partnerId:e.target.value})} required><option value="">Choose a partner</option>{partners.map((partner)=><option key={partner.id} value={partner.id}>{partner.user.name} {partner.isOnline?'· online':''}</option>)}</select></label><button className="button button-dark"><Truck size={14}/> Assign delivery</button></form></div></div>:null}
    {!loading&&active==='customers'?<div className="panel admin-table-panel"><div className="panel-head"><div><span className="eyebrow"><i/> OUR NEIGHBORS</span><h2>Customer accounts</h2></div><span className="table-count">{customers.length} people</span></div><div className="data-table-wrap"><table className="data-table"><thead><tr><th>Customer</th><th>Contact</th><th>Orders</th><th>Account</th></tr></thead><tbody>{customers.map((customer)=><tr key={customer.id}><td><b>{customer.name}</b></td><td>{customer.email||customer.phone}</td><td>{customer._count.orders}</td><td><span className={`status-pill ${customer.isActive?'status-confirmed':'status-cancelled'}`}>{customer.isActive?'Active':'Paused'}</span></td></tr>)}</tbody></table></div></div>:null}
    </section></div></div>;
}

function Metric({icon:Icon,label,value}:{icon:typeof Activity;label:string;value:string|number}){return <article className="metric-card"><span><Icon size={16}/></span><small>{label}</small><strong>{value}</strong></article>;}
function ProductsTable({products}:{products:Product[]}){return <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th></tr></thead><tbody>{products.map((product)=><tr key={product.id}><td><b>{product.name}</b><small>{product.unit}</small></td><td>{product.category?.name||'—'}</td><td>₹{product.price}</td><td><span className={`stock-count ${(product.inventory?.quantity??0)<=5?'stock-low':''}`}>{product.inventory?.quantity??0}</span></td></tr>)}</tbody></table></div>;}
function OrdersTable({orders,onStatus}:{orders:Order[];onStatus:(id:string,status:string)=>Promise<void>}){return <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Order</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody>{orders.map((order)=><tr key={order.id}><td><b>{order.orderNumber}</b><small>{new Date(order.createdAt).toLocaleDateString('en-IN')}</small></td><td>{order.items?.length||0}</td><td>₹{order.total}</td><td><select className="status-select" value={order.status} onChange={(e)=>void onStatus(order.id,e.target.value)}>{['PENDING','CONFIRMED','PREPARING','PICKED_UP','OUT_FOR_DELIVERY','DELIVERED','CANCELLED'].map((status)=><option key={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div>;}
