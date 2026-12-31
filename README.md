# Freshdrop

Freshdrop is a full-stack neighborhood grocery delivery app. It combines a responsive React storefront with an Express API, PostgreSQL data model, Redis-backed cart cache, role-based operations pages, and live order and courier updates.

## Apps and features

- **Customer storefront:** responsive home and category pages, product details, search and deal filters, persistent cart, address book, registration, password and OTP sign-in, checkout, order history, reorder, and live tracking.
- **Admin workspace:** sales and order overview, product management, order status control, stock adjustments with audit records, customer list, delivery partner setup, and delivery assignment.
- **Delivery workspace:** partner availability, assigned route, pickup and delivery steps, location updates, and customer delivery-code confirmation.
- **API:** Express and TypeScript modules for authentication, catalog, addresses, cart, orders, payments, reviews, notifications, uploads, admin, and delivery.
- **Database:** Prisma/PostgreSQL models for users and roles, category trees, products and variants, inventory and adjustments, carts, orders and status history, payments, delivery partners and assignments, OTPs, refresh tokens, reviews, banners, deals, and notifications.
- **Realtime and jobs:** Socket.IO rooms for user, order, admin, and courier events; Inngest order-created workflow for notifications.
- **Integrations:** Stripe Checkout, Razorpay, Cloudinary uploads, SMTP OTP delivery, Redis, and Inngest activate when their environment variables are set. Cash on delivery and local storefront demo data work without provider keys.

## Repository map

```text
client/                 React 19 + TypeScript + Vite customer app
  src/components/       storefront, cart, admin, delivery UI
  src/pages/            shop, product, account, checkout, tracking, workspaces
  src/state/            auth and cart state
  src/lib/              API client and local demo orders
server/                 Express + TypeScript API
  prisma/schema.prisma  PostgreSQL data model
  prisma/seed.ts        local catalog and role accounts
  src/routes/           API modules
  src/config/           Prisma, Redis, Inngest
docker-compose.yml      local PostgreSQL and Redis
render.yaml             Render API, PostgreSQL, and Key Value blueprint
vercel.json             Vercel React build and SPA routing
```

## Run locally

Requirements: Node.js 20 or newer, npm, and Docker Desktop (or your own PostgreSQL and Redis services).

1. Copy `.env.example` to `.env`. Keep the local example secrets local and replace them before sharing any deployment.
2. Start local data services:

   ```sh
   npm run docker:up
   ```

3. Install dependencies, generate Prisma Client, create the local tables, and add sample data:

   ```sh
   npm install
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```

4. Start the API and storefront together:

   ```sh
   npm run dev
   ```

   The storefront runs at `http://localhost:5173`; the API and Socket.IO server run at `http://localhost:3001`.

Local seeded accounts are set in `.env.example`: `admin@freshdrop.local`, `shopper@freshdrop.local`, and the delivery phone `+919999000001`. Passwords and the dev OTP are local defaults; change the seed passwords before any shared environment.

## Production configuration

The Vercel project builds the React storefront and serves the Express API through the wildcard rewrite in `vercel.json` and `api/router.ts`. Connect a PostgreSQL provider such as Neon through Vercel Marketplace and provide `DATABASE_URL`, `JWT_SECRET`, and `JWT_REFRESH_SECRET` in the Vercel project environment. The Vercel build initializes the schema and upserts the seed catalog and role accounts. Since the API shares the storefront domain, `VITE_API_URL` can stay empty. Redis is optional; the cart uses PostgreSQL when Redis is not configured. Vercel Functions are request-based, so tracking uses frequent API polling there; the Socket.IO server remains available for a persistent Node host.

Add secrets only in the hosting provider's environment settings. Stripe needs `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`; configure the webhook at `/api/payments/stripe/webhook`. Razorpay needs its key ID and secret. OTP email needs SMTP settings; Cloudinary uploads and Inngest jobs are optional. Payment choices are rejected before inventory reservation when their provider keys are missing.

The included Render blueprint remains an alternative persistent-API deployment. Its start command uses `prisma db push` to initialize or synchronize a new database from the schema. For a mature production database, replace that with reviewed Prisma migration files and `prisma migrate deploy`.

## Useful commands

```sh
npm run build       # compile API and client
npm run db:generate # regenerate Prisma Client
npm run db:seed     # add/update local seed records
npm run docker:down # stop local PostgreSQL and Redis
```
