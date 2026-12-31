import type { Category, Product } from './types';

const image = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&h=540&q=82`;
const categoryMap: Record<string, Category> = {
  'fresh-produce': { id: 'sample-fresh', name: 'Fresh produce', slug: 'fresh-produce' },
  'dairy-eggs': { id: 'sample-dairy', name: 'Dairy & eggs', slug: 'dairy-eggs' },
  bakery: { id: 'sample-bakery', name: 'Bakery', slug: 'bakery' },
  pantry: { id: 'sample-pantry', name: 'Pantry', slug: 'pantry' },
  snacks: { id: 'sample-snacks', name: 'Snacks', slug: 'snacks' },
  drinks: { id: 'sample-drinks', name: 'Drinks', slug: 'drinks' },
  'baby-care': { id: 'sample-baby', name: 'Baby care', slug: 'baby-care' },
  'personal-care': { id: 'sample-care', name: 'Personal care', slug: 'personal-care' },
  'frozen-foods': { id: 'sample-frozen', name: 'Frozen foods', slug: 'frozen-foods' },
  'meat-seafood': { id: 'sample-meat', name: 'Meat & seafood', slug: 'meat-seafood' },
};

export const categories = Object.values(categoryMap);
export const sampleProducts: Product[] = [
  { id: 'sample-avocado', name: 'Avocado, ripe & ready', slug: 'avocado-ripe-ready', unit: '2 pieces · India', price: 129, originalPrice: 149, imageUrl: image('photo-1523049673857-eb18f1d7b578'), category: categoryMap['fresh-produce'], isDeal: true, inventory: { quantity: 16, reserved: 0 } },
  { id: 'sample-berries', name: 'Sweet strawberries', slug: 'sweet-strawberries', unit: '250 g · Mahabaleshwar', price: 99, originalPrice: 129, imageUrl: image('photo-1464965911861-746a04b4bca6'), category: categoryMap['fresh-produce'], isDeal: true, inventory: { quantity: 22, reserved: 0 } },
  { id: 'sample-milk', name: 'Whole milk', slug: 'whole-milk', unit: '1 litre · Farm fresh', price: 69, imageUrl: image('photo-1563636619-e9143da7973b'), category: categoryMap['dairy-eggs'], inventory: { quantity: 40, reserved: 0 } },
  { id: 'sample-bread', name: 'Slow-rise sourdough', slug: 'slow-rise-sourdough', unit: '400 g · Baked today', price: 145, originalPrice: 165, imageUrl: image('photo-1509440159596-0249088772ff'), category: categoryMap.bakery, isDeal: true, inventory: { quantity: 12, reserved: 0 } },
  { id: 'sample-bananas', name: 'Robusta bananas', slug: 'robusta-bananas', unit: '6 pieces · Maharashtra', price: 45, imageUrl: image('photo-1571771894821-ce9b6c11b08e'), category: categoryMap['fresh-produce'], inventory: { quantity: 30, reserved: 0 } },
  { id: 'sample-eggs', name: 'Free-range eggs', slug: 'free-range-eggs', unit: '6 pieces · Happy hens', price: 95, originalPrice: 110, imageUrl: image('photo-1518569656558-1f25e69d93d7'), category: categoryMap['dairy-eggs'], isDeal: true, inventory: { quantity: 24, reserved: 0 } },
  { id: 'sample-tomatoes', name: 'Cherry tomatoes', slug: 'cherry-tomatoes', unit: '250 g · Sweet & bright', price: 79, imageUrl: image('photo-1546094096-0df4bcaaa337'), category: categoryMap['fresh-produce'], inventory: { quantity: 18, reserved: 0 } },
  { id: 'sample-spinach', name: 'Baby spinach', slug: 'baby-spinach', unit: '150 g · Washed & ready', price: 49, originalPrice: 59, imageUrl: image('photo-1576045057995-568f588f82fb'), category: categoryMap['fresh-produce'], isDeal: true, inventory: { quantity: 21, reserved: 0 } },
  { id: 'sample-coffee', name: 'Morning blend coffee', slug: 'morning-blend-coffee', unit: '200 g · Small batch', price: 289, imageUrl: image('photo-1447933601403-0c6688de566e'), category: categoryMap.pantry, inventory: { quantity: 10, reserved: 0 } },
  { id: 'sample-oats', name: 'Creamy rolled oats', slug: 'creamy-rolled-oats', unit: '500 g · Whole grain', price: 119, originalPrice: 139, imageUrl: image('photo-1517673132405-a56a62b18caf'), category: categoryMap.pantry, isDeal: true, inventory: { quantity: 17, reserved: 0 } },
  { id: 'sample-granola', name: 'Honey & almond granola', slug: 'honey-almond-granola', unit: '300 g · A little crunch', price: 199, imageUrl: image('photo-1517093157656-b9eccef91cb1'), category: categoryMap.snacks, inventory: { quantity: 9, reserved: 0 } },
  { id: 'sample-oliveoil', name: 'First press olive oil', slug: 'first-press-olive-oil', unit: '250 ml · Extra virgin', price: 349, originalPrice: 399, imageUrl: image('photo-1474979266404-7eaacbcd87c5'), category: categoryMap.pantry, isDeal: true, inventory: { quantity: 8, reserved: 0 } },
];
