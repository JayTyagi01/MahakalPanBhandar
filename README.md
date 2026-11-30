# Mahakal Pan Bhandar

A responsive Next.js storefront for the Figma reference, including the homepage, shop, product pages, cart, checkout with COD/Razorpay/UPI, order confirmation, sign in/register, account, orders, wishlist, order tracking, help/contact and a shop admin dashboard.

## Local setup

1. Install Node.js 20.9 or later and MySQL 8 (or a compatible MariaDB server).
2. Create a database and app user using your hosting control panel or phpMyAdmin. Do not use the MySQL root account for the live app.
3. In phpMyAdmin, select the new database, choose **Import**, and import [`database/schema.sql`](./database/schema.sql). This creates the tables and inserts the starter product catalogue.
4. Copy `.env.example` to `.env.local` and enter your MySQL and SMTP provider settings. Add the owner/admin email addresses to `ADMIN_EMAILS`. Generate a random secret of at least 32 characters for `EMAIL_OTP_SECRET`.
5. Create an admin login with `node scripts/create-admin.mjs owner@example.com`. The script accepts only addresses in `ADMIN_EMAILS`, stores a salted scrypt password hash, and prints a generated password once.
6. Run the application:

   ```bash
   npm install
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000). The Next.js server connects directly to MySQL; phpMyAdmin is for managing/importing the database, not the application API. Keep `.env.local` private and configure the same server-side variables in your deployment provider.

For an existing database, import [`database/migrations/2026-11-storefront-features.sql`](./database/migrations/2026-11-storefront-features.sql) once before restarting the app. Then import [`database/migrations/2026-11-category-management.sql`](./database/migrations/2026-11-category-management.sql) and [`database/migrations/2026-11-checkout-cod-controls.sql`](./database/migrations/2026-11-checkout-cod-controls.sql), in that order. The latter adds product/category COD settings and separate pending checkout-session tables.

## Catalogue management

The admin Products section can upload PNG, JPEG, or WebP product and category images up to 5 MB. Uploaded image bytes are stored in MySQL and served from the app. Admins can view and edit categories in the Categories section; a category can only be deleted after its products have been removed or reassigned. New categories require a name and image and immediately appear in the product editor. COD can be enabled or disabled for each product and category; it is available only when both settings are enabled. Products can be marked age-restricted; the storefront asks customers to self-declare that they are at least 18 before viewing or adding those products. This prompt is not identity or legal age verification.

## Online payments

Cash on delivery is available only for carts where every product and its category allow COD. Other carts require an online payment. To enable Razorpay, set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Set `RAZORPAY_WEBHOOK_SECRET` to the webhook secret configured in the Razorpay Dashboard, and register `https://your-domain/api/payments/webhook` there for the `payment.captured` event. Cards, net banking, wallets, and UPI are offered through Razorpay Checkout. Use HTTPS in production.

Online methods remain unavailable until Razorpay API credentials are configured. Prepaid checkouts reserve stock in a separate checkout session; an `orders` row is created only after the server verifies a captured payment with Razorpay, either from the signed browser callback or the signed webhook. COD orders can be created immediately. Test with Razorpay test keys and a test webhook before enabling production credentials.

For production, grant the app DB user only the required permissions on this database, enable TLS for remote MySQL connections, use HTTPS, use a real SMTP provider’s credentials, and configure a backup/restore process. Never commit secrets or paste them into support chats.

## Storefront images

Storefront images are served from `public/exported-images/`, with each image stored in its own folder. Product, category, brand, and page imagery in the app uses these exported copies. The database seed uses the same paths; existing product and order records with legacy `/assets/products/` image paths are mapped to the exported copies when loaded. The original source files remain in `public/assets/`.

## Sign-in and checkout

Customer sign-in uses a random, one-time six-digit email code sent through the configured SMTP server; entering a valid code signs the customer in automatically. A verified email that has not been used before creates its customer account on first sign-in. Codes expire after ten minutes, are stored as keyed hashes, allow at most five attempts, and can be requested once per minute per email. Admins sign in with a generated password stored as a salted scrypt hash in `admin_credentials`; sign-in locks for 15 minutes after five failed attempts. Admin access is limited to the comma-separated `ADMIN_EMAILS` allowlist. Customer/admin sessions use random, hashed database tokens in HTTP-only cookies. No phone number is used to sign in or register. Checkout separately requests a delivery phone number for the courier and an email address for order records/updates.

Order confirmations and order-status updates are emailed to the customer and the admin addresses in `ADMIN_EMAILS`; `p220600361@gmail.com` also receives admin notices. These emails use the same SMTP settings as sign-in codes. If email delivery fails, the order/status change remains saved and the delivery error is logged by the server.

## APIs

- `GET /api/products` returns the product catalogue.
- `POST /api/orders` validates checkout details, current product prices and stock, then creates a COD order or a separate Razorpay/UPI checkout session. Prepaid orders are created by `POST /api/payments/verify` only after Razorpay confirms capture. Delivery is ₹40, waived for orders of ₹499 or more.
- `POST /api/payments/abandon` checks Razorpay before releasing stock from a closed checkout; it creates an order if Razorpay confirms the payment was captured.
- `POST /api/payments/webhook` verifies Razorpay’s webhook signature and records confirmed `payment.captured` events.
- `POST /api/orders/lookup` returns a tracking summary for an order reference and its checkout delivery phone number.
- `POST /api/auth/request-code` sends a customer email code.
- `POST /api/admin/login` verifies an allowlisted admin email and password.
- `POST /api/auth/verify-code` verifies a code and creates an HTTP-only session.
- `GET /api/auth/session` returns the current signed-in identity; `POST /api/auth/logout` ends that session.
- `GET /api/account` returns the signed-in customer’s profile and order history.
- `GET`, `POST`, and `DELETE /api/wishlist` read or update the signed-in customer’s saved products.
- `GET /api/admin` returns orders/products to an authenticated admin; `PATCH /api/admin` updates an order status or product; `POST /api/admin` creates a product; `DELETE /api/admin` removes a product when it is not referenced by an order; `POST /api/admin/logout` ends the admin session.

The admin dashboard is at `/admin`. The API uses parameterized SQL; COD order placement, prepaid stock reservation, payment confirmation, and order cancellation/reopening are transaction-backed.

## Available checkout and payment

Cash on delivery appears only when all cart items and their categories allow it. Razorpay and UPI appear at checkout when Razorpay credentials are configured; carts that disallow COD must use online payment.

## Validation

```bash
npm run lint
npx tsc --noEmit
npm run build
```
