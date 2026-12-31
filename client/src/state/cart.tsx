import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Product } from '../types';

export type CartEntry = { product: Product; quantity: number };
type CartContextValue = {
  items: CartEntry[];
  count: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  add: (product: Product, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  clear: () => void;
};
const CartContext = createContext<CartContextValue | null>(null);
function readCart(): CartEntry[] {
  try { const value = JSON.parse(localStorage.getItem('freshdrop-cart') || '[]'); return Array.isArray(value) ? value as CartEntry[] : []; } catch { return []; }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartEntry[]>(readCart);
  function commit(next: CartEntry[]) {
    setItems(next);
    localStorage.setItem('freshdrop-cart', JSON.stringify(next));
  }
  const value = useMemo<CartContextValue>(() => {
    const subtotal = items.reduce((sum, entry) => sum + entry.product.price * entry.quantity, 0);
    return {
      items,
      count: items.reduce((sum, entry) => sum + entry.quantity, 0),
      subtotal,
      deliveryFee: subtotal === 0 || subtotal >= 499 ? 0 : 35,
      total: subtotal + (subtotal === 0 || subtotal >= 499 ? 0 : 35),
      add(product, quantity = 1) {
        const existing = items.find((entry) => entry.product.id === product.id);
        commit(existing ? items.map((entry) => entry.product.id === product.id ? { ...entry, product, quantity: entry.quantity + quantity } : entry) : [...items, { product, quantity }]);
      },
      setQuantity(productId, quantity) {
        commit(quantity <= 0 ? items.filter((entry) => entry.product.id !== productId) : items.map((entry) => entry.product.id === productId ? { ...entry, quantity } : entry));
      },
      clear() { commit([]); },
    };
  }, [items]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used within CartProvider');
  return value;
}
