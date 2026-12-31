import { Minus, Plus, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Product } from '../types';
import { useCart } from '../state/cart';

export default function ProductCard({ product }: { product: Product }) {
  const cart = useCart();
  const quantity = cart.items.find((item) => item.product.id === product.id)?.quantity || 0;
  const stock = product.inventory?.quantity != null ? product.inventory.quantity - (product.inventory.reserved || 0) : null;
  return (
    <article className="product-card">
      <Link to={`/product/${product.slug}`} aria-label={`View ${product.name}`} className="product-image-link"><div className="product-image" style={{ backgroundImage: product.imageUrl ? `url("${product.imageUrl}")` : undefined }}>
        <span className={`product-badge ${product.isDeal ? 'product-badge-sale' : ''}`}>{product.isDeal ? 'GOOD DEAL' : product.isFeatured ? 'FRESH PICK' : product.category?.name || 'MARKET PICK'}</span>
        <span className="rating-chip" aria-label="Rated 4.9 out of 5"><Star size={11} fill="currentColor" /> 4.9</span>
      </div></Link>
      <div className="product-info">
        <h3><Link to={`/product/${product.slug}`}>{product.name}</Link></h3>
        <p>{product.unit}</p>
        <div className="product-buy-row"><div className="product-price"><strong>₹{product.price}</strong>{product.originalPrice ? <del>₹{product.originalPrice}</del> : null}</div>
          {quantity ? <div className="quantity-stepper"><button type="button" aria-label={`Remove one ${product.name}`} onClick={() => cart.setQuantity(product.id, quantity - 1)}><Minus size={13} /></button><b>{quantity}</b><button type="button" aria-label={`Add one ${product.name}`} disabled={stock !== null && quantity >= stock} onClick={() => cart.add(product)}><Plus size={13} /></button></div> : <button className="add-button" type="button" disabled={stock === 0} onClick={() => cart.add(product)}>{stock === 0 ? 'SOLD OUT' : 'ADD +'}</button>}
        </div>
      </div>
    </article>
  );
}
