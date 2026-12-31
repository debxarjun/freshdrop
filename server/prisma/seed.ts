import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

const categorySeeds = [
  { name: 'Fresh produce', slug: 'fresh-produce', sortOrder: 1 },
  { name: 'Dairy & eggs', slug: 'dairy-eggs', sortOrder: 2 },
  { name: 'Bakery', slug: 'bakery', sortOrder: 3 },
  { name: 'Pantry', slug: 'pantry', sortOrder: 4 },
  { name: 'Snacks', slug: 'snacks', sortOrder: 5 },
  { name: 'Drinks', slug: 'drinks', sortOrder: 6 },
  { name: 'Baby care', slug: 'baby-care', sortOrder: 7 },
  { name: 'Personal care', slug: 'personal-care', sortOrder: 8 },
  { name: 'Frozen foods', slug: 'frozen-foods', sortOrder: 9 },
  { name: 'Meat & seafood', slug: 'meat-seafood', sortOrder: 10 },
];

const productSeeds = [
  ['Avocado, ripe & ready', 'fresh-produce', '2 pieces · India', 129, 149, 'photo-1523049673857-eb18f1d7b578', true, 16],
  ['Sweet strawberries', 'fresh-produce', '250 g · Mahabaleshwar', 99, 129, 'photo-1464965911861-746a04b4bca6', true, 22],
  ['Whole milk', 'dairy-eggs', '1 litre · Farm fresh', 69, null, 'photo-1563636619-e9143da7973b', false, 40],
  ['Slow-rise sourdough', 'bakery', '400 g · Baked today', 145, 165, 'photo-1509440159596-0249088772ff', true, 12],
  ['Robusta bananas', 'fresh-produce', '6 pieces · Maharashtra', 45, null, 'photo-1571771894821-ce9b6c11b08e', false, 30],
  ['Free-range eggs', 'dairy-eggs', '6 pieces · Happy hens', 95, 110, 'photo-1518569656558-1f25e69d93d7', true, 24],
  ['Cherry tomatoes', 'fresh-produce', '250 g · Sweet & bright', 79, null, 'photo-1546094096-0df4bcaaa337', false, 18],
  ['Baby spinach', 'fresh-produce', '150 g · Washed & ready', 49, 59, 'photo-1576045057995-568f588f82fb', true, 21],
  ['Morning blend coffee', 'pantry', '200 g · Small batch', 289, null, 'photo-1447933601403-0c6688de566e', false, 10],
  ['Creamy rolled oats', 'pantry', '500 g · Whole grain', 119, 139, 'photo-1517673132405-a56a62b18caf', true, 17],
  ['Honey & almond granola', 'snacks', '300 g · A little crunch', 199, null, 'photo-1517093157656-b9eccef91cb1', false, 9],
  ['First press olive oil', 'pantry', '250 ml · Extra virgin', 349, 399, 'photo-1474979266404-7eaacbcd87c5', true, 8],
] as const;

async function main() {
  const categories = new Map<string, string>();
  for (const item of categorySeeds) {
    const category = await prisma.category.upsert({ where: { slug: item.slug }, update: item, create: item });
    categories.set(item.slug, category.id);
  }
  for (const [name, categorySlug, unit, price, originalPrice, image, isDeal, stock] of productSeeds) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const product = await prisma.product.upsert({
      where: { slug },
      update: { categoryId: categories.get(categorySlug)!, unit, price, originalPrice, imageUrl: `https://images.unsplash.com/${image}?auto=format&fit=crop&w=800&q=82`, isDeal, isFeatured: true, isActive: true },
      create: { slug, name, categoryId: categories.get(categorySlug)!, unit, price, originalPrice, imageUrl: `https://images.unsplash.com/${image}?auto=format&fit=crop&w=800&q=82`, isDeal, isFeatured: true },
    });
    await prisma.inventory.upsert({ where: { productId: product.id }, update: {}, create: { productId: product.id, quantity: stock } });
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.upsert({ where: { email: adminEmail }, update: { name: 'Freshdrop admin', passwordHash, role: UserRole.ADMIN, isActive: true }, create: { name: 'Freshdrop admin', email: adminEmail, passwordHash, role: UserRole.ADMIN } });
  }
  const customerEmail = (process.env.SEED_CUSTOMER_EMAIL || '').trim().toLowerCase();
  const customerPassword = process.env.SEED_CUSTOMER_PASSWORD;
  if (customerEmail && customerPassword) {
    const passwordHash = await bcrypt.hash(customerPassword, 12);
    const customer = await prisma.user.upsert({ where: { email: customerEmail }, update: { name: 'Aanya Mehta', passwordHash, role: UserRole.CUSTOMER, isActive: true }, create: { name: 'Aanya Mehta', email: customerEmail, passwordHash, role: UserRole.CUSTOMER } });
    if (!(await prisma.address.count({ where: { userId: customer.id } }))) {
      await prisma.address.create({ data: { userId: customer.id, label: 'Home', line1: '22, Pali Hill', line2: 'Bandra West', city: 'Mumbai', state: 'Maharashtra', postalCode: '400050', latitude: 19.0596, longitude: 72.8295, isDefault: true } });
    }
  }
  const phone = process.env.SEED_DELIVERY_PHONE;
  if (phone) {
    const deliveryPassword = process.env.SEED_DELIVERY_PASSWORD;
    const passwordHash = deliveryPassword ? await bcrypt.hash(deliveryPassword, 12) : undefined;
    const user = await prisma.user.upsert({ where: { phone }, update: { name: 'Ravi Kumar', role: UserRole.DELIVERY, isActive: true, ...(passwordHash ? { passwordHash } : {}) }, create: { phone, name: 'Ravi Kumar', role: UserRole.DELIVERY, passwordHash } });
    await prisma.deliveryPartner.upsert({ where: { userId: user.id }, update: { vehicle: 'Bicycle' }, create: { userId: user.id, vehicle: 'Bicycle' } });
  }

  console.log(`Seeded ${categorySeeds.length} categories and ${productSeeds.length} products.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
