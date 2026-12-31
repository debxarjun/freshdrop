export type Role = 'CUSTOMER' | 'ADMIN' | 'DELIVERY';
export type User = { id: string; name: string; email?: string | null; phone?: string | null; role: Role };
export type Category = { id: string; name: string; slug: string; description?: string | null; imageUrl?: string | null; children?: Category[] };
export type Product = {
  id: string;
  name: string;
  slug: string;
  unit: string;
  price: number;
  originalPrice?: number | null;
  imageUrl?: string | null;
  category?: Category;
  categorySlug?: string;
  inventory?: { quantity: number; reserved: number } | null;
  isDeal?: boolean;
  isFeatured?: boolean;
  description?: string;
  brand?: string | null;
};
export type Address = { id: string; label: string; line1: string; line2?: string; city: string; state: string; postalCode: string; isDefault: boolean; latitude?: number | null; longitude?: number | null };
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'PICKED_UP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';
export type Order = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: string;
  paymentMethod: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  createdAt: string;
  items: Array<{ id: string; name: string; unit: string; price: number; quantity: number }>;
  address?: Address;
  statusHistory?: Array<{ id: string; status: OrderStatus; note?: string; createdAt: string }>;
  assignment?: { partner?: { latitude?: number | null; longitude?: number | null; user?: { name: string; phone?: string | null } } };
};

