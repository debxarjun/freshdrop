import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin, Search, ShoppingBag, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../state/auth';
import { useCart } from '../state/cart';

export default function Shell() {
  const { user } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  function search(event: FormEvent) {
    event.preventDefault();
    navigate(`/shop?q=${encodeURIComponent(query)}`);
  }
  return <>
    <div className="announcement"><span className="status-dot" /> A little good news: free delivery over ₹499 <span className="announcement-separator">·</span> <strong>Fresh picks, fast hands.</strong></div>
    <header className="site-header">
      <div className="topbar page-wrap">
        <Link className="brand" to="/"><span className="brand-icon">✳</span><span>fresh<span>drop</span></span></Link>
        <button className="location-button" type="button" onClick={() => navigate('/account/addresses')}><MapPin size={17} /><span><small>Delivering to</small><b>Bandra West, Mumbai <span className="tiny-chevron">⌄</span></b></span></button>
        <form className="search-field" onSubmit={search}><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search for anything delicious…" /><kbd>⌘ K</kbd></form>
        <NavLink className="account-link" to={user ? '/account' : '/login'}><span className="account-avatar">{user ? user.name.slice(0, 1).toUpperCase() : <UserRound size={15} />}</span><span className="account-label">{user ? user.name.split(' ')[0] : 'Sign in'}</span></NavLink>
        <button className="bag-button" type="button" onClick={() => navigate('/cart')}><ShoppingBag size={17} /><span className="bag-label">Your bag</span><b>{cart.count}</b></button>
      </div>
      <nav className="main-nav page-wrap"><NavLink to="/shop">Shop</NavLink><NavLink to="/shop?deals=true">Deals <small>today</small></NavLink><NavLink to="/shop?category=fresh-produce">Fresh produce</NavLink><NavLink to="/shop?category=pantry">Pantry</NavLink><NavLink to="/shop?category=dairy-eggs">Dairy & eggs</NavLink><NavLink to="/shop?category=bakery">Bakery</NavLink><NavLink to="/orders">My orders <ArrowRight size={12} /></NavLink><span className="nav-spacer" /></nav>
    </header>
    <main><Outlet /></main>
    <footer className="site-footer"><div className="page-wrap footer-main"><Link className="brand footer-brand" to="/"><span className="brand-icon">✳</span><span>fresh<span>drop</span></span></Link><span>Fresh picks for the everyday.</span><div className="footer-links"><Link to="/shop">Market</Link><Link to="/orders">Orders</Link><Link to="/admin">Admin</Link><Link to="/delivery">Delivery</Link></div><span>© 2026 Freshdrop Market</span></div><div className="page-wrap footer-note">A neighborhood market, reimagined. <span>✳</span></div></footer>
    <nav className="mobile-nav"><NavLink to="/"><span>⌂</span>Home</NavLink><NavLink to="/shop"><span>⌕</span>Shop</NavLink><NavLink to="/cart"><span>▱</span>Bag {cart.count ? `(${cart.count})` : ''}</NavLink><NavLink to={user ? '/account' : '/login'}><span>◉</span>Account</NavLink></nav>
  </>;
}
