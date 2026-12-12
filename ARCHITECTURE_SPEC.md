# Enterprise MERN E-Commerce Platform: Master Specification & AI Build Prompt

---

## PART 1: Master Senior-Developer Prompt (Copy & Paste)

> **How to use:** Save this entire file as `ARCHITECTURE_SPEC.md` in your project root. Attach it to your AI coding assistant (Gemini, Cursor, Windsurf, etc.), then copy and paste the prompt below—replacing `[PHASE_NUMBER]` with `Phase 1`, `Phase 2`, etc., one phase at a time.

```text
Act as a Principal Full-Stack TypeScript Engineer (10+ years of production MERN experience) building a fault-tolerant, enterprise-grade e-commerce platform.

Your single source of truth is the attached `ARCHITECTURE_SPEC.md`. You must strictly adhere to every invariant, schema, index, state machine transition, and security rule defined in it.

### Engineering Standards (Non-Negotiable)
1. **Zero Shortcuts:** Never leave `// TODO`, placeholder logic, mock data, or simplified CRUD in place of real business logic. Implement every edge case, validation rule, and error path.
2. **Strict TypeScript:** Write strict, strongly typed TypeScript (`strict: true`, zero `any`). Define explicit interfaces and infer types from Zod schemas wherever possible.
3. **Clean Architecture:** Strictly enforce `routes -> middlewares -> controllers -> services -> models` on the backend. Controllers must only parse validated input and return `ApiSuccess`/`ApiError` envelopes; all business logic, transactions, and SDK calls live in services.
4. **Defensive & Transactional Code:** Treat all client input as untrusted. Use integer math (paise/cents) for all money, Mongoose `ClientSession` transactions for atomic inventory/order operations, and HMAC-SHA256 verification + deduplication for webhooks.
5. **Production-Ready Frontend:** Separate server state (TanStack Query) from client state (Zustand). Include loading skeletons, optimistic updates with rollback, accessible markup, and graceful error boundaries.
6. **Test-Driven Verification:** For every critical backend flow, write automated Vitest + Supertest integration tests (using `mongodb-memory-server`) that explicitly prove security, concurrency safety, and error handling.

### Current Task
Execute **[PHASE_NUMBER]** from Section 6 of `ARCHITECTURE_SPEC.md`.

Before writing code:
1. Briefly list the exact files you will create or modify in this phase.
2. Confirm which architectural invariants from Section 2 apply to this phase.
3. Generate the complete, production-ready code for every file in this phase, followed by the exact commands to run type-checks and tests to verify it.

Do not move to the next phase until I confirm this phase passes all checks.
```

---

## PART 2: Non-Negotiable Architectural Invariants

```yaml
document_type: "Authoritative Full-Stack Implementation Spec"
target_stack:
  language: "TypeScript (strict: true) across client and server"
  frontend: "React 19, Vite, Tailwind CSS, React Router v7, TanStack Query v5, Zustand"
  backend: "Node.js 22 LTS, Express.js, Mongoose 8, Zod"
  database: "MongoDB Atlas (Replica Set required for ACID transactions)"
  optional_cache: "Redis (hot catalog read-through cache)"
  media: "Multer (memoryStorage) + Cloudinary"
  payments: "Razorpay (INR) or Stripe PaymentIntents (USD) - adapter pattern"
  notifications: "PDFKit (invoices), Nodemailer or Resend (transactional email)"
  testing: "Vitest + Supertest + mongodb-memory-server"

hard_invariants:
  - "ALL monetary values MUST be stored and computed as integers in smallest currency unit (paise or cents). Never use floating-point decimals for money."
  - "NEVER trust req.body for product prices, tax, shipping, discount totals, or payment confirmation status."
  - "Webhook endpoint MUST mount express.raw({ type: 'application/json' }) BEFORE global express.json()."
  - "Every inventory deduction MUST use conditional atomic update (stock >= qty) inside a Mongoose ClientSession transaction."
  - "RBAC MUST be enforced on Express routes via authenticate + authorize('admin') middleware, never only in React."
  - "Order documents MUST embed immutable item snapshots (name, image, sku, unitPrice) at checkout time."
  - "Products MUST use soft-delete (isActive: false); never hard-delete products referenced by historical orders."
  - "No secrets or .env files may be hardcoded or committed; validate all process.env variables at boot with Zod."
```

---

## PART 3: Canonical Monorepo Structure & API Envelopes

Enforce strict unidirectional dependency flow on the backend: `routes -> middlewares -> controllers -> services -> models`.

```text
mern-ecommerce/
├── ARCHITECTURE_SPEC.md
├── client/
│   └── src/
│       ├── app/                 # Router, QueryClient, ErrorBoundary, Providers
│       ├── features/
│       │   ├── auth/            # Login, Register, Verify, Reset, Demo Login buttons
│       │   ├── catalog/         # Home, ProductList (URL-synced), PDP, Wishlist
│       │   ├── cart/            # Guest localStorage + DB merge, CartDrawer
│       │   ├── checkout/        # Address selector, Coupon input, Gateway widget
│       │   ├── orders/          # Order history, Tracking timeline, Cancel, PDF download
│       │   ├── reviews/         # Verified-buyer review form & list
│       │   └── admin/           # Lazy-loaded (/admin/*) CRUD, Fulfillment, Analytics
│       ├── lib/                 # Axios instance (401 refresh interceptor), formatMoney
│       └── components/ui/       # Skeletons, Toasts, Modals, Accessible inputs
└── server/
    └── src/
        ├── config/              # env.ts (Zod), db.ts, cloudinary.ts, payment.ts, redis.ts
        ├── middlewares/         # authenticate, authorize, validate(zod), rateLimit, errorHandler
        ├── modules/
        │   ├── auth/            # routes, controller, service, schema, model
        │   ├── users/           # profile, embedded addresses, admin user suspension
        │   ├── products/        # catalog, variants/SKUs, categories, media upload
        │   ├── cart/            # guest merge, item CRUD
        │   ├── coupons/         # promo rules, usage tracking
        │   ├── orders/          # atomic checkout, state machine, refunds, PDF invoice
        │   ├── webhooks/        # raw-body HMAC verification, event deduplication
        │   ├── reviews/         # verified-buyer guard, rating aggregation
        │   └── analytics/       # MongoDB $facet/$group pipelines
        ├── jobs/                # abandonedOrderReaper.ts (cron every 5 min)
        ├── utils/               # AppError, ApiResponse, asyncHandler, pdfInvoice, mailer
        ├── scripts/             # seed.ts (deterministic demo customer, admin, catalog)
        └── tests/               # auth, checkout-concurrency, webhook-security, pricing
```

### Standard API Response & Error Envelopes

```ts
export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  meta?: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface ApiError {
  success: false;
  error: {
    code:
      | 'VALIDATION_ERROR'
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'NOT_FOUND'
      | 'CONFLICT'
      | 'OUT_OF_STOCK'
      | 'INVALID_STATE_TRANSITION'
      | 'RATE_LIMITED'
      | 'INTERNAL_ERROR';
    message: string;
    details?: Array<{ field: string; issue: string }>;
  };
}
```

---

## PART 4: Database Schemas & Indexing Strategy (MongoDB / Mongoose)

All schemas use `{ timestamps: true }`. Read-heavy list queries must apply `.lean()` and `.select()`.

```ts
// 1. User Collection
interface IAddress {
  _id: ObjectId;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

interface IUser {
  name: string;
  email: string;                     // unique index, lowercase, trimmed
  passwordHash: string;              // bcrypt (10-12 salt rounds), select: false
  role: 'customer' | 'admin';
  isVerified: boolean;
  isSuspended: boolean;
  verificationTokenHash?: string;    // SHA-256 hash, TTL 24h
  verificationTokenExp?: Date;
  resetPasswordTokenHash?: string;   // SHA-256 hash, TTL 15m
  resetPasswordTokenExp?: Date;
  refreshTokenHashes: string[];      // Supports rotation & multi-device revocation
  addresses: IAddress[];             // Bounded embedded array (max 10)
  wishlist: ObjectId[];              // ref: 'Product'
}

// 2. Category Collection
interface ICategory {
  name: string;
  slug: string;                      // unique index
  parentId?: ObjectId;
  isActive: boolean;
}

// 3. Product Collection
interface IVariant {
  _id: ObjectId;
  sku: string;                       // unique sparse index
  attributes: Record<string, string>;// e.g., { size: "L", color: "Navy" }
  price: number;                     // integer in paise/cents
  stock: number;                     // integer >= 0
}

interface IProduct {
  name: string;
  slug: string;                      // unique index
  description: string;
  categoryId: ObjectId;              // ref: 'Category'
  basePrice: number;                 // integer in paise/cents (lowest variant price)
  variants: IVariant[];
  images: Array<{ url: string; publicId: string; alt: string }>;
  averageRating: number;             // default 0, computed via Reviews aggregation
  numReviews: number;                // default 0
  isFeatured: boolean;
  isActive: boolean;                 // soft-delete flag (default true)
}
// Required Product Indexes:
// { slug: 1 } unique
// { categoryId: 1, basePrice: 1, isActive: 1 } compound
// { name: "text", description: "text" } text search
// { "variants.sku": 1 } unique sparse

// 4. Cart Collection (NEVER store prices here)
interface ICart {
  userId: ObjectId;                  // unique index, ref: 'User'
  items: Array<{
    productId: ObjectId;             // ref: 'Product'
    variantId: ObjectId;
    quantity: number;                // integer >= 1
  }>;
}

// 5. Coupon Collection
interface ICoupon {
  code: string;                      // unique uppercase index
  discountType: 'PERCENT' | 'FLAT';
  discountValue: number;             // % (1-90) or integer paise/cents
  maxDiscountCap?: number;           // integer paise/cents for PERCENT coupons
  minCartSubtotal: number;           // integer paise/cents
  maxGlobalUses: number;
  currentGlobalUses: number;
  maxUsesPerUser: number;
  usedBy: Array<{ userId: ObjectId; count: number }>;
  expiresAt: Date;
  isActive: boolean;
}

// 6. Order Collection (Immutable Snapshot Pattern)
type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
type OrderStatus = 'PENDING' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';

interface IOrder {
  orderNumber: string;               // unique human-readable ID, e.g., ORD-2026-000142
  userId: ObjectId;                  // ref: 'User', indexed
  items: Array<{
    productId: ObjectId;
    variantId: ObjectId;
    sku: string;
    name: string;                    // snapshot
    image: string;                   // snapshot
    attributes: Record<string, string>;
    unitPrice: number;               // snapshot in paise/cents
    quantity: number;
  }>;
  shippingAddress: Omit<IAddress, '_id' | 'isDefault'>;
  pricing: {
    subtotal: number;
    couponCode?: string;
    discount: number;
    tax: number;
    shippingFee: number;
    grandTotal: number;              // subtotal - discount + tax + shippingFee
  };
  paymentGateway: 'RAZORPAY' | 'STRIPE';
  paymentIntentId: string;           // unique sparse index
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  trackingNumber?: string;
  courierName?: string;
  expiresAt: Date;                   // createdAt + 20 mins (for PENDING stock release)
  statusHistory: Array<{ status: OrderStatus; changedAt: Date; actorId?: ObjectId; note?: string }>;
}
// Required Order Indexes:
// { userId: 1, createdAt: -1 }
// { paymentIntentId: 1 } unique sparse
// { paymentStatus: 1, expiresAt: 1 } (for abandoned stock reaper job)
// { orderStatus: 1, createdAt: -1 } (for admin analytics)

// 7. WebhookEvent Collection (Idempotency Store)
interface IWebhookEvent {
  eventId: string;                   // unique index (gateway event ID)
  gateway: 'RAZORPAY' | 'STRIPE';
  eventType: string;
  processedAt: Date;
}

// 8. Review Collection
interface IReview {
  userId: ObjectId;
  productId: ObjectId;
  orderId: ObjectId;                 // proof of delivered purchase
  rating: number;                    // integer 1..5
  comment: string;
}
// Required Review Index:
// { userId: 1, productId: 1 } unique compound
```

---

## PART 5: Detailed Feature Specifications (All 6 Modules)

### Module 1: Authentication, Authorization & User Account
*   **Registration & Verification:** Validate input with Zod. Hash password using `bcrypt` (cost factor 12). Reject duplicate emails with `409 Conflict`. Generate a 32-byte random token, store its SHA-256 hash with 24h expiry, and email the verification link.
*   **Token Rotation & Cookies:** On login (block if `isSuspended: true`), issue a **15-minute JWT Access Token** (`{ sub, role }`) and a **7-day JWT Refresh Token** in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. Store only refresh token hashes in `User.refreshTokenHashes`. On `POST /api/auth/refresh`, rotate the token; if a previously rotated token is reused, revoke all refresh tokens for that user.
*   **Password Recovery:** `POST /api/auth/forgot-password` always returns a generic `200 OK` to prevent user enumeration. Reset tokens expire in 15 minutes and are single-use. Resetting or changing passwords clears `refreshTokenHashes`.
*   **Account & Address Book:** Profile editing, password change (verifying old password), and up to 10 embedded shipping addresses where setting `isDefault: true` atomically unsets `isDefault` on all others.

### Module 2: Storefront & Product Discovery
*   **Landing Page Projections:** `GET /api/products/home` returns featured banners, top categories, best-sellers, and newest arrivals using `.select('name slug basePrice images averageRating numReviews variants.stock')`.
*   **Server-Side Search, Multi-Facet Filter & Pagination:** `GET /api/products` supports `q` (text search), `category`, `minPrice`, `maxPrice`, `minRating`, `inStock=true`, `sort` (`price_asc`, `price_desc`, `newest`, `rating`), `page`, and `limit` (max 50). Always filter by `isActive: true`.
*   **URL-Synced Frontend State:** React binds search (debounced 350 ms), filters, sort, and pagination to `useSearchParams()`.
*   **Product Detail Page (PDP):** Multi-image gallery, variant/SKU picker updating live price and stock badges (`0` -> "Out of Stock", `1-5` -> "Only X left", `>5` -> "In Stock"), verified reviews, and related products.
*   **Wishlist:** Persisted on `User.wishlist` with optimistic UI toggles and one-click "Move to Cart".

### Module 3: Cart, Checkout & Payment Pipeline
*   **Guest-to-User Cart Merge:** Store guest items in `localStorage`. On login, call `POST /api/cart/merge`; sum quantities for matching `(productId, variantId)` pairs, cap against live stock, and clear `localStorage`.
*   **Atomic Checkout Execution Sequence:**
    1.  Accept ONLY `{ shippingAddressId, couponCode?, paymentGateway }` from the client.
    2.  Load user's `Cart` and live `Product` records. Reject if empty or any product has `isActive: false`.
    3.  Validate `couponCode` (active, unexpired, min subtotal, global cap, per-user cap).
    4.  Compute `subtotal`, `discount`, `tax`, `shippingFee`, and `grandTotal` strictly in integer paise/cents.
    5.  Inside a **MongoDB ClientSession transaction**:
        *   For each item, execute `Product.findOneAndUpdate({ _id: productId, isActive: true, variants: { $elemMatch: { _id: variantId, stock: { $gte: qty } } } }, { $inc: { 'variants.$.stock': -qty } }, { session })`.
        *   If any returns `null`, abort transaction and return `409 Conflict` (`OUT_OF_STOCK`).
        *   Atomically increment coupon usage counts if applied.
        *   Insert `Order` with `paymentStatus: 'PENDING'`, `orderStatus: 'PENDING'`, `expiresAt: now + 20m`, and embedded snapshots.
        *   Commit transaction.
    6.  Create gateway intent (`razorpay.orders.create` or `stripe.paymentIntents.create`) with `amount: grandTotal` and `metadata: { orderId }`. Save `paymentIntentId` and return client secret/order ID.
*   **Signed & Idempotent Webhook (`POST /api/webhooks/:gateway`):**
    1.  Verify HMAC-SHA256 signature on raw Buffer body; return `400` on mismatch.
    2.  Insert gateway unique event ID into `WebhookEvent`; if duplicate key error `11000`, immediately return `200 OK`.
    3.  On success: if `order.paymentStatus === 'PENDING'`, mark `PAID`, clear user `Cart`, and send confirmation email.
    4.  On failure/expiry: transition to `CANCELLED` / `FAILED` and atomically `$inc` stock back inside a transaction.
*   **Abandoned Stock Reaper (`abandonedOrderReaper.ts`):** Runs every 5 minutes via `node-cron`. Finds `{ paymentStatus: 'PENDING', expiresAt: { $lt: new Date() } }`, marks `CANCELLED`, and atomically restores stock and coupon counts.

### Module 4: Order Lifecycle, Invoices & Verified Reviews
*   **Strict Order State Machine:** Any transition not listed below MUST return `400 Bad Request` (`INVALID_STATE_TRANSITION`).

```yaml
order_state_machine:
  PENDING:
    - to: PAID
      actor: WEBHOOK_ONLY
      side_effects: ["clear user cart", "send confirmation email"]
    - to: CANCELLED
      actor: WEBHOOK_OR_REAPER
      side_effects: ["restore variant stock", "decrement coupon usage"]
  PAID:
    - to: PROCESSING
      actor: ADMIN
    - to: CANCELLED
      actor: CUSTOMER_OR_ADMIN
      side_effects: ["trigger gateway refund API", "set paymentStatus=REFUNDED", "restore variant stock", "send refund email"]
  PROCESSING:
    - to: SHIPPED
      actor: ADMIN
      requires: ["trackingNumber", "courierName"]
      side_effects: ["send shipping notification email"]
    - to: CANCELLED
      actor: CUSTOMER_OR_ADMIN
      side_effects: ["trigger gateway refund API", "set paymentStatus=REFUNDED", "restore variant stock", "send refund email"]
  SHIPPED:
    - to: DELIVERED
      actor: ADMIN
      side_effects: ["unlock verified-buyer review eligibility", "send delivery email"]
  DELIVERED:
    - to: REFUNDED
      actor: ADMIN
      side_effects: ["trigger gateway refund API", "set paymentStatus=REFUNDED"]
  CANCELLED: []
  REFUNDED: []
```

*   **PDF Invoices:** `GET /api/orders/:id/invoice` verifies owner/admin and `paymentStatus === 'PAID'`, then streams a `PDFKit` invoice built from the order's immutable snapshots.
*   **Verified-Buyer Reviews:** `POST /api/products/:productId/reviews` requires a `DELIVERED` order containing `productId` (`403` otherwise). Enforce `{ userId: 1, productId: 1 }` uniqueness and recalculate `Product.averageRating` and `numReviews` via aggregation.

### Module 5: Admin Panel & Analytics Dashboard
*   **Code-Split Admin Bundle:** Lazy-load `/admin/*` via `React.lazy()` behind an admin role guard so regular shoppers never download charting libraries.
*   **Product & Media Pipeline:** `Multer` (`memoryStorage`, max 5 MB, JPEG/PNG/WebP allowlist) -> Cloudinary upload -> save `{ url, publicId, alt }`. Delete Cloudinary asset on image removal; soft-delete products (`isActive: false`).
*   **Inventory & Fulfillment:** Low-stock alert panel (variants with `stock <= 5`) with inline stock updates; filterable order fulfillment table with tracking entry, valid state transitions, and manual refunds; coupon and user suspension controls.
*   **Aggregation Analytics (`GET /api/admin/analytics?range=30d`):** Single `$facet` pipeline on `Orders` (`paymentStatus: 'PAID'`) returning:
    1.  `kpis`: total revenue, paid order count, Average Order Value (`$avg`).
    2.  `revenueTrend`: daily/monthly totals via `$dateToString`.
    3.  `statusBreakdown`: counts by `orderStatus`.
    4.  `topProducts`: `$unwind: '$items'` -> `$group` by `productId` -> `$sort` desc -> `$limit: 5`.

### Module 6: Security, UX, Testing & Production Pointers
*   **Express Middleware Order (`app.ts`):**
    1.  `POST /api/webhooks/:gateway` with `express.raw({ type: 'application/json' })`
    2.  `helmet()`
    3.  `cors({ origin: env.ALLOWED_ORIGINS, credentials: true })`
    4.  `express.json({ limit: '1mb' })` + `cookieParser()`
    5.  NoSQL operator sanitization (strip keys starting with `$` or containing `.`)
    6.  `express-rate-limit` (strict on `/api/auth/*` and `/api/orders/checkout`)
    7.  Routes with `validate(zodSchema)`
    8.  `404` catch-all -> centralized `errorHandler`
*   **Frontend UX:** Skeleton loaders, optimistic updates with rollback (wishlist/cart), React Error Boundaries, keyboard-accessible modals, responsive mobile-first layouts, and inline Zod validation.
*   **Required Test Suite:**
    *   `auth.test.ts`: registration, HttpOnly cookie flags, token refresh rotation, RBAC `403` on admin routes.
    *   `checkout.concurrency.test.ts`: two simultaneous `Promise.all` checkouts for `stock: 1` -> one `201`, one `409 OUT_OF_STOCK`, final `stock: 0`.
    *   `pricing.tampering.test.ts`: tampered client prices ignored; server computes authoritative `grandTotal`.
    *   `webhook.security.test.ts`: invalid HMAC rejected (`400`); duplicate valid event is a `200` no-op.
*   **CI/CD & Recruiter Access:** GitHub Actions running `tsc --noEmit`, ESLint, Prettier, and `vitest run`. Deploy to Vercel (client), Render/Railway (server), MongoDB Atlas (DB) with `GET /api/health`, deterministic `npm run seed`, and **one-click Demo Customer & Demo Admin login buttons**.

---

## PART 6: Complete REST API Endpoint Matrix

| Module | Method & Path | Access | Key Behavior / Status Codes |
|---|---|---|---|
| **Health** | `GET /api/health` | Public | Server uptime and MongoDB connection state (`200` / `503`) |
| **Auth** | `POST /api/auth/register` | Public (Rate-Limited) | Creates unverified user, hashes password, emails verify link (`201` / `409`) |
| **Auth** | `GET /api/auth/verify-email` | Public | Validates hashed token, sets `isVerified: true` (`200` / `400`) |
| **Auth** | `POST /api/auth/login` | Public (Rate-Limited) | Returns access token + HttpOnly refresh cookie (`200` / `401` / `403`) |
| **Auth** | `POST /api/auth/refresh` | Cookie | Rotates refresh token; revokes all on reuse (`200` / `401`) |
| **Auth** | `POST /api/auth/logout` | Auth | Removes current refresh hash and clears cookie (`200`) |
| **Auth** | `POST /api/auth/forgot-password` | Public (Rate-Limited) | Sends 15m reset link; always returns generic `200` |
| **Auth** | `POST /api/auth/reset-password` | Public | Verifies token, updates password, clears refresh hashes (`200` / `400`) |
| **User** | `GET, PATCH /api/users/me` | Auth | Reads/updates profile; separate `PATCH /api/users/me/password` |
| **User** | `POST, PATCH, DELETE /api/users/me/addresses/:id?` | Auth | CRUD on embedded shipping addresses with atomic default flag |
| **User** | `GET, POST, DELETE /api/users/me/wishlist/:productId?` | Auth | Lists or toggles wishlist products |
| **Catalog** | `GET /api/products/home` | Public | Projected landing sections (featured, best-sellers, newest) |
| **Catalog** | `GET /api/products` | Public | Search, multi-facet filter, sort, pagination (`isActive: true`) |
| **Catalog** | `GET /api/products/:slug` | Public | Full PDP details, variants, live stock, related products (`200` / `404`) |
| **Cart** | `GET, POST, PATCH, DELETE /api/cart/items/:variantId?` | Auth | DB cart CRUD hydrated dynamically with live product prices |
| **Cart** | `POST /api/cart/merge` | Auth | Merges guest localStorage items into DB cart capped at live stock |
| **Checkout** | `POST /api/coupons/validate` | Auth | Dry-run coupon eligibility preview against live cart (`200` / `400`) |
| **Checkout** | `POST /api/orders/checkout` | Auth (Rate-Limited) | Atomic stock reservation, pending order, gateway intent (`201` / `409`) |
| **Webhook** | `POST /api/webhooks/:gateway` | Gateway Signature | Raw-body HMAC verification, event dedup, paid/failed updates (`200` / `400`) |
| **Orders** | `GET /api/orders/me` & `GET /api/orders/:id` | Auth (Owner/Admin) | Paginated order history and single order timeline |
| **Orders** | `POST /api/orders/:id/cancel` | Auth (Owner) | Cancels `PAID`/`PROCESSING` order, triggers refund, restocks (`200` / `400`) |
| **Orders** | `GET /api/orders/:id/invoice` | Auth (Owner/Admin) | Streams `PDFKit` invoice from order snapshot (`200` / `403`) |
| **Reviews** | `GET, POST /api/products/:productId/reviews` | Public / Verified Buyer | Lists reviews; `POST` requires `DELIVERED` order + recomputes rating (`201` / `403`) |
| **Admin** | `POST, PATCH, DELETE /api/admin/products/:id?` | Admin | Product/variant CRUD, Cloudinary uploads, soft-delete (`isActive: false`) |
| **Admin** | `PATCH /api/admin/products/:id/variants/:vid/stock` | Admin | Inline stock update for low-stock management |
| **Admin** | `GET, PATCH /api/admin/orders/:id?` | Admin | Fulfillment filter table, state transitions, tracking info, manual refund |
| **Admin** | `POST, PATCH /api/admin/coupons/:id?` | Admin | Create and toggle promo codes |
| **Admin** | `GET, PATCH /api/admin/users/:id/suspend` | Admin | View users and toggle account suspension |
| **Admin** | `GET /api/admin/analytics` | Admin | Single `$facet` aggregation returning KPIs, trends, status counts, top SKUs |

---

## PART 7: Phased Execution Roadmap

1.  **Phase 1 — Foundation & Auth:** Monorepo setup, Zod env config, Mongoose connection, `errorHandler`, `User` model, auth routes with rotating cookies, and `auth.test.ts`.
2.  **Phase 2 — Catalog, Media & Cart:** `Category`, `Product` (with variants and indexes), `Cart`, Cloudinary upload pipeline, URL-synced search/filter API, guest cart merge, and `seed.ts`.
3.  **Phase 3 — Atomic Checkout & Webhooks:** `Coupon`, `Order`, `WebhookEvent`, transactional stock reservation, payment gateway adapter, raw-body HMAC webhook route, `abandonedOrderReaper.ts`, plus `checkout.concurrency.test.ts`, `pricing.tampering.test.ts`, and `webhook.security.test.ts`.
4.  **Phase 4 — Post-Purchase & Reviews:** Order state machine enforcement, refund integration, `PDFKit` invoices, transactional emails, and verified-buyer reviews with rating aggregation.
5.  **Phase 5 — Admin Analytics & Storefront UI:** Lazy-loaded `/admin/*` portal, `$facet` analytics dashboard, customer storefront with TanStack Query/Zustand, skeletons, optimistic updates, and one-click Demo login buttons.
6.  **Phase 6 — CI/CD & Production Hardening:** GitHub Actions workflow, verify `helmet`/CORS/rate limits, deploy to Vercel + Render + MongoDB Atlas, and validate `/api/health`.
