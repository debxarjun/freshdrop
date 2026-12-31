import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import Shell from './components/Shell';
import Home, { CatalogPage } from './pages/Home';
import ProductPage from './pages/ProductPage';
import AccountPage, { AccountAddressesPage } from './pages/Account';
import { CartPage, CheckoutPage } from './pages/CartCheckout';
import OrdersPage from './pages/Orders';
import TrackingPage from './pages/Tracking';
import AdminPage from './pages/Admin';
import DeliveryPage from './pages/Delivery';
import { useAuth } from './state/auth';

function Protected({roles,children}:{roles?:Array<'CUSTOMER'|'ADMIN'|'DELIVERY'>;children:ReactNode}){
  const {user,ready}=useAuth();
  const location=useLocation();
  if(!ready)return <div className="page-wrap loading-panel"><span className="loading-dot"/> Just a second…</div>;
  if(!user)return <Navigate to={`/login?next=${encodeURIComponent(location.pathname+location.search)}`} replace/>;
  if(roles&&!roles.includes(user.role))return <Navigate to="/account" replace/>;
  return children;
}

export default function App(){return <Routes><Route element={<Shell/>}><Route path="/" element={<Home/>}/><Route path="/shop" element={<CatalogPage/>}/><Route path="/product/:slug" element={<ProductPage/>}/><Route path="/login" element={<AccountPage/>}/><Route path="/register" element={<AccountPage/>}/><Route path="/account" element={<AccountPage/>}/><Route path="/account/addresses" element={<AccountAddressesPage/>}/><Route path="/cart" element={<CartPage/>}/><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/orders" element={<OrdersPage/>}/><Route path="/track/:id" element={<TrackingPage/>}/><Route path="/admin/*" element={<Protected roles={['ADMIN']}><AdminPage/></Protected>}/><Route path="/delivery/*" element={<Protected roles={['DELIVERY']}><DeliveryPage/></Protected>}/><Route path="*" element={<Navigate to="/" replace/>}/></Route></Routes>;}
