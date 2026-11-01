# Mahakal Pan Bhandar

A responsive Next.js storefront for the Figma reference, including the homepage, shop, product pages, cart, COD checkout, order confirmation, sign in/register, account, orders, wishlist, order tracking, help/contact and a shop admin dashboard.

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

For production, grant the app DB user only the required permissions on this database, enable TLS for remote MySQL connections, use HTTPS, use a real SMTP provider’s credentials, and configure a backup/restore process. Never commit secrets or paste them into support chats.

## Storefront images

Storefront images are served from `public/exported-images/`, with each image stored in its own folder. Product, category, brand, and page imagery in the app uses these exported copies. The database seed uses the same paths; existing product and order records with legacy `/assets/products/` image paths are mapped to the exported copies when loaded. The original source files remain in `public/assets/`.

## Sign-in and checkout

Customer sign-in uses a random, one-time six-digit email code sent through the configured SMTP server; entering a valid code signs the customer in automatically. A verified email that has not been used before creates its customer account on first sign-in. Codes expire after ten minutes, are stored as keyed hashes, allow at most five attempts, and can be requested once per minute per email. Admins sign in with a generated password stored as a salted scrypt hash in `admin_credentials`; sign-in locks for 15 minutes after five failed attempts. Admin access is limited to the comma-separated `ADMIN_EMAILS` allowlist. Customer/admin sessions use random, hashed database tokens in HTTP-only cookies. No phone number is used to sign in or register. Checkout separately requests a delivery phone number for the courier and an email address for order records/updates.

## APIs

- `GET /api/products` returns the product catalogue.
- `POST /api/orders` validates checkout details, current product prices and stock, then creates a cash-on-delivery order in a MySQL transaction. Delivery is ₹40, waived for orders of ₹499 or more.
- `POST /api/orders/lookup` returns a tracking summary for an order reference and its checkout delivery phone number.
- `POST /api/auth/request-code` sends a customer email code.
- `POST /api/admin/login` verifies an allowlisted admin email and password.
- `POST /api/auth/verify-code` verifies a code and creates an HTTP-only session.
- `GET /api/auth/session` returns the current signed-in identity; `POST /api/auth/logout` ends that session.
- `GET /api/account` returns the signed-in customer’s profile and order history.
- `GET`, `POST`, and `DELETE /api/wishlist` read or update the signed-in customer’s saved products.
- `GET /api/admin` returns orders/products to an authenticated admin; `PATCH /api/admin` updates an order status or product; `POST /api/admin` creates a product; `DELETE /api/admin` removes a product when it is not referenced by an order; `POST /api/admin/logout` ends the admin session.

The admin dashboard is at `/admin`. The API uses parameterized SQL; order placement, stock reservation, and order cancellation/reopening are transaction-backed.

## Available checkout and payment

Cash on delivery is the only payment option. No online payment provider is configured.

## Validation

```bash
npm run lint
npx tsc --noEmit
npm run build
```
