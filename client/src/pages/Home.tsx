import { ArrowRight, Clock3, Heart, Leaf, MapPin, ShieldCheck, Smile } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { categories as demoCategories, sampleProducts } from '../data';
import { api } from '../lib/api';
import type { Category, Product } from '../types';

const categoryTiles = [
  ['fresh-produce', '🥑', 'Fresh produce', 'From the farm'], ['dairy-eggs', '🥛', 'Dairy & eggs', 'The everyday good'], ['bakery', '🍞', 'Bakery', 'Warm, every day'], ['pantry', '🥫', 'Pantry', 'Good staples'], ['snacks', '🥨', 'Snacks', 'Little treats'], ['drinks', '🧃', 'Drinks', 'Sip something nice'], ['baby-care', '🧸', 'Baby care', 'Tiny essentials'], ['personal-care', '🧴', 'Personal care', 'Feel like you'], ['frozen-foods', '🧊', 'Frozen foods', 'Ready when you are'], ['meat-seafood', '🐟', 'Meat & seafood', 'Fresh catch']
];
const benefits = [[Clock3, 'Quick by nature', 'At your door in 12–20 min'], [Leaf, 'Picked with care', 'Freshness you can taste'], [Heart, 'Good to your wallet', 'Honest prices, every day'], [Smile, 'People who care', 'Here when you need us']] as const;

export function useCatalog() {
  const [products, setProducts] = useState<Product[]>(sampleProducts);
  const [allCategories, setAllCategories] = useState<Category[]>(demoCategories);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.all([api<{ products: Product[] }>('/products?limit=60'), api<{ categories: Category[] }>('/categories')]).then(([productData, categoryData]) => {
      if (!alive) return;
      if (productData.products.length) setProducts(productData.products);
      if (categoryData.categories.length) setAllCategories(categoryData.categories);
      setConnected(true);
    }).catch(() => { if (alive) setConnected(false); });
    return () => { alive = false; };
  }, []);
  return { products, categories: allCategories, connected };
}

export default function Home() {
  const { products } = useCatalog();
  const featured = products.filter((product) => product.isFeatured || product.isDeal).slice(0, 4);
  return <div className="page-wrap home-page">
    <section className="hero-section">
      <div className="hero-copy"><span className="eyebrow"><i /> YOUR LOCAL MARKET, REIMAGINED</span><h1>Good groceries.<br /><em>Great timing.</em></h1><p>All the fresh things and everyday favorites you need, delivered with a little extra care.</p><div className="hero-actions"><Link className="button button-dark" to="/shop">Start shopping <ArrowRight size={15} /></Link><div className="delivery-promise"><span>✳</span><div><b>At your door in 12–20 min</b><small>Fresh picks, fast hands.</small></div></div></div><div className="neighbor-rating"><span className="avatar-stack"><i>J</i><i>M</i><i>S</i></span><span><b>4.9/5</b> from your neighbors</span><span className="gold-stars">★★★★★</span></div></div>
      <div className="hero-photo"><div className="hero-caption"><span>✳</span><div><small>Picked fresh this morning</small><b>Little things, done well.</b></div></div><div className="hero-sticker"><strong>12</strong><small>MIN<br />DELIVERY</small></div><div className="photo-doodle">✳</div></div>
    </section>
    <section className="benefit-strip">{benefits.map(([Icon, title, subtitle]) => <div className="benefit" key={title}><span className="benefit-icon"><Icon size={16} /></span><div><b>{title}</b><small>{subtitle}</small></div></div>)}</section>
    <section className="category-section"><div className="section-head"><div><span className="eyebrow"><i /> LITTLE AISLES, BIG LOVE</span><h2>Find your <em>kind of good.</em></h2></div><Link className="text-link" to="/shop">Explore the market <ArrowRight size={13} /></Link></div><div className="category-grid">{categoryTiles.map(([slug, icon, title, sub]) => <Link to={`/shop?category=${slug}`} className="category-tile" key={slug}><span className="category-art">{icon}</span><b>{title}</b><small>{sub}</small></Link>)}</div></section>
    <section className="offer-section"><article className="offer-card offer-orange"><div className="offer-copy"><span>YOUR FIRST DROP</span><h3>A fresh start<br />for 15% less.</h3><p>Use <b>HELLOFRESH</b> at checkout</p><Link to="/shop?deals=true">Shop your deal <ArrowRight size={13} /></Link></div><div className="offer-orange-art"><i /><i /><span>✳</span></div><b className="offer-stamp">15%<small>OFF</small></b></article><article className="offer-card offer-green"><div className="offer-copy"><span>THE DAILY GREENS</span><h3>A little greener.<br />A lot happier.</h3><p>Leafy favorites from ₹49</p><Link to="/shop?category=fresh-produce">Get your greens <ArrowRight size={13} /></Link></div><div className="offer-greens-art"><i>❧</i><i>❧</i><i>❧</i></div><b className="offer-stamp green-stamp">FROM<small>₹49</small></b></article></section>
    <section className="featured-section"><div className="section-head"><div><span className="eyebrow"><i /> THE GOOD STUFF</span><h2>Picked for <em>your kitchen.</em></h2></div><Link className="text-link" to="/shop">See all 60+ picks <ArrowRight size={13} /></Link></div><div className="product-grid">{featured.map((product) => <ProductCard key={product.id} product={product} />)}</div></section>
    <section className="neighbor-banner"><div><span>✳ A SMALL THANK YOU</span><h2>Good food is<br /><em>better shared.</em></h2><p>Give your neighbor ₹100 off their first basket. Get ₹100 back when they do.</p><Link to="/shop" className="button button-light">Share the good stuff <ArrowRight size={14} /></Link></div><div className="neighbor-basket">🧺<small>NEIGHBORHOOD<br />GOODNESS ✳</small></div></section>
    <div className="bottom-saying"><MapPin size={14} /> Made for the everyday, delivered with a little extra. <ShieldCheck size={14} /></div>
  </div>;
}

export function CatalogPage() {
  const { products, categories: allCategories } = useCatalog();
  const [params, setParams] = useSearchParams();
  const initialCategory = params.get('category') || 'all';
  const query = params.get('q')?.toLowerCase() || '';
  const dealsOnly = params.get('deals') === 'true';
  const active = initialCategory;
  const [sort, setSort] = useState('popular');
  const visible = products.filter((product) => {
    const category = product.category?.slug || product.categorySlug || '';
    return (active === 'all' || category === active) && (!dealsOnly || product.isDeal) && (!query || `${product.name} ${product.unit} ${product.brand || ''}`.toLowerCase().includes(query));
  }).sort((a, b) => sort === 'price-asc' ? a.price - b.price : sort === 'price-desc' ? b.price - a.price : Number(b.isFeatured || b.isDeal) - Number(a.isFeatured || a.isDeal));
  const chooseCategory = (category: string) => { const next = new URLSearchParams(params); if (category === 'all') next.delete('category'); else next.set('category', category); setParams(next); };
  const clearFilters = () => { const next = new URLSearchParams(params); next.delete('category'); next.delete('deals'); next.delete('q'); setParams(next); };
  return <div className="page-wrap catalog-page"><div className="breadcrumb"><Link to="/">Home</Link><span>/</span> Market</div><div className="section-head catalog-head"><div><span className="eyebrow"><i /> THE NEIGHBORHOOD MARKET</span><h1>{dealsOnly ? 'A little extra for less.' : query ? `Good finds for “${params.get('q')}”.` : 'What’s on your list?'}</h1><p>Everyday favorites, fresh from people who care.</p></div><label className="sort-control">Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="popular">Popular</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></label></div><div className="catalog-layout"><aside className="catalog-sidebar"><b>Shop by aisle</b><button className={active === 'all' ? 'chosen' : ''} onClick={() => chooseCategory('all')}>Everything <span>{products.length}</span></button>{allCategories.map((category) => <button className={active === category.slug ? 'chosen' : ''} key={category.id} onClick={() => chooseCategory(category.slug)}>{category.name}</button>)}<div className="sidebar-help"><span>✳</span><b>Need a hand?</b><small>Our little team is right here.</small></div></aside><div><div className="catalog-toolbar"><span>{visible.length} good things</span><button onClick={clearFilters}>Clear filters <ArrowRight size={12} /></button></div>{visible.length ? <div className="product-grid">{visible.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <div className="empty-state"><span>⌕</span><h2>No matches just yet.</h2><p>Try a different search or browse the whole market.</p><button className="button button-dark" onClick={clearFilters}>Show everything</button></div>}</div></div></div>;
}
