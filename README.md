# Aurelia Commerce — Enterprise MERN E-Commerce Platform

Production-grade full-stack TypeScript e-commerce monorepo built strictly against [ARCHITECTURE_SPEC.md](./ARCHITECTURE_SPEC.md).

## Architecture Highlights
- **Strict TypeScript (`strict: true`, zero `any`)** across Express API (`server/`) and React 19 + Vite (`client/`).
- **Integer-Only Monetary Math:** All prices, discounts, taxes, shipping fees, and totals are stored and computed as integers in the smallest currency unit (paise/cents).
- **Atomic Checkout & Concurrency Safety:** Conditional inventory deduction (`stock >= qty`) and coupon consumption inside MongoDB Replica Set `ClientSession` transactions, plus a 5-minute `node-cron` abandoned-order reaper.
- **Raw-Body Signed Webhooks:** `/api/webhooks/:gateway` mounts `express.raw({ type: 'application/json' })` before `express.json()`, enforces HMAC-SHA256 verification (Razorpay & Stripe), and deduplicates events via `WebhookEvent`.
- **Auth & RBAC:** 15-minute JWT access tokens, 7-day rotating `HttpOnly`, `SameSite=Strict` refresh cookies with reuse detection, and server-side `authenticate` + `authorize('admin')`.
- **Post-Purchase & Code-Split Admin:** Strict order state machine, gateway refunds, `PDFKit` snapshot invoices, verified-buyer reviews (`DELIVERED` guard), and lazy-loaded `/admin/*` portal powered by a single `$facet` aggregation pipeline.

## Local Quickstart

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment files:**
   - Copy `server/.env.example` to `server/.env` and set a MongoDB Replica Set URI (`MONGODB_URI`) plus distinct 32+ char `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
   - Copy `client/.env.example` to `client/.env`.

3. **Seed demo data (idempotent):**
   ```bash
   npm run seed
   ```
   - **Demo Customer:** `customer@demo.com` / `DemoPass123!`
   - **Demo Admin:** `admin@demo.com` / `AdminPass123!`
   - One-click **Demo Customer** and **Demo Admin** buttons are also available on `/login`.

4. **Run development servers:**
   ```bash
   npm run dev:server
   npm run dev:client
   ```

5. **Run full verification suite:**
   ```bash
   npm run typecheck
   npm run lint
   npm run format:check
   npm run build
   npm run test
   ```

## Production Deployment

1. **MongoDB Atlas:** Provision an M0/M10 Replica Set cluster (required for `ClientSession` transactions) and configure `MONGODB_URI`.
2. **Backend (Render / Railway):** Deploy using [`render.yaml`](./render.yaml). Set all secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ALLOWED_ORIGINS` = your Vercel URL, `CLIENT_URL`, `COOKIE_SECURE=true`, Cloudinary, Razorpay/Stripe). Configure the health check on `GET /api/health` (`200` when DB connected, `503` when disconnected).
3. **Frontend (Vercel):** Set Root Directory to `client` (uses [`client/vercel.json`](./client/vercel.json) for SPA rewrites and security headers) and set `VITE_API_URL=https://<your-api-domain>/api`.
4. **Post-Deploy Verification:**
   - Verify `GET https://<your-api-domain>/api/health` returns `200` with `database: "connected"`.
   - Run `npm run seed` once against production/staging DB if demo access is desired.
