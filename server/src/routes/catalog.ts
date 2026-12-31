import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { asyncRoute } from '../utils';

export const catalogRouter = Router();

catalogRouter.get('/categories', asyncRoute(async (_req, res) => {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { children: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
  });
  return res.json({ categories: categories.filter((category) => !category.parentId) });
}));

catalogRouter.get('/banners', asyncRoute(async (_req, res) => {
  const now = new Date();
  const banners = await prisma.banner.findMany({
    where: { isActive: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
    orderBy: { sortOrder: 'asc' },
  });
  return res.json({ banners });
}));

catalogRouter.get('/products', asyncRoute(async (req, res) => {
  const query = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const sort = String(req.query.sort || 'popular');
  const min = Number(req.query.min || 0);
  const max = Number(req.query.max || 1000000);
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    price: { gte: min, lte: max },
    ...(category ? { category: { slug: category } } : {}),
    ...(query ? { OR: [{ name: { contains: query, mode: 'insensitive' } }, { brand: { contains: query, mode: 'insensitive' } }, { description: { contains: query, mode: 'insensitive' } }] } : {}),
    ...(req.query.deals === 'true' ? { isDeal: true } : {}),
  };
  const orderBy: Prisma.ProductOrderByWithRelationInput = sort === 'price-asc' ? { price: 'asc' } : sort === 'price-desc' ? { price: 'desc' } : sort === 'newest' ? { createdAt: 'desc' } : { sortOrder: 'asc' };
  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({ where, orderBy: [orderBy, { name: 'asc' }], skip: (page - 1) * limit, take: limit, include: { category: true, inventory: true, variants: { where: { isActive: true } }, _count: { select: { reviews: true } } } }),
    prisma.product.count({ where }),
  ]);
  return res.json({ products, page, limit, total, pages: Math.ceil(total / limit) });
}));

catalogRouter.get('/products/:slug', asyncRoute(async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { slug: req.params.slug },
    include: { category: true, inventory: true, variants: { where: { isActive: true } }, reviews: { take: 8, orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true } } } } },
  });
  if (!product || !product.isActive) return res.status(404).json({ error: 'We could not find that product.' });
  return res.json({ product });
}));

catalogRouter.get('/search/suggestions', asyncRoute(async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (query.length < 2) return res.json({ suggestions: [] });
  const suggestions = await prisma.product.findMany({ where: { isActive: true, name: { contains: query, mode: 'insensitive' } }, select: { id: true, name: true, slug: true, imageUrl: true, price: true }, take: 6, orderBy: { sortOrder: 'asc' } });
  return res.json({ suggestions });
}));
