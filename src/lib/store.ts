import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { getDatabase } from "./db";
import type { Category, Order, OrderItem, Product } from "./catalog";

type ProductRow = RowDataPacket & {
  id: string; slug: string; name: string; category: string; category_label: string;
  description: string; price: number; weight: string; image: string; badge: string | null;
  featured: number; age_restricted: number; cod_available: number; category_cod_available: number;
  has_image_data: number; sort_order?: number; stock: number;
};
type OrderRow = RowDataPacket & {
  id: string; customer_email: string; customer_name: string; customer_phone: string;
  address: string; city: string; pincode: string; subtotal: number; shipping: number;
  total: number; payment_method: Order["paymentMethod"]; payment_status: Order["paymentStatus"];
  payment_provider: Order["paymentProvider"] | null; provider_order_id: string | null;
  provider_payment_id: string | null; status: Order["status"]; created_at: Date | string;
};
type ItemRow = RowDataPacket & {
  order_id: string; product_id: string; product_name: string; product_image: string;
  quantity: number; unit_price: number;
};
type ImageRow = RowDataPacket & { image_data: Buffer; image_mime_type: string };
type CategoryRow = RowDataPacket & {
  slug: string; name: string; image: string; has_image_data: number; sort_order: number; cod_available: number;
};
type CheckoutSessionRow = RowDataPacket & {
  id: string; customer_email: string; customer_name: string; customer_phone: string;
  address: string; city: string; pincode: string; subtotal: number; shipping: number; total: number;
  payment_method: "razorpay" | "upi"; payment_provider: "razorpay"; provider_order_id: string | null;
  provider_payment_id: string | null; order_id: string | null; status: "pending" | "completed" | "failed";
};
type CheckoutSessionItemRow = RowDataPacket & {
  product_id: string; product_name: string; product_image: string; quantity: number; unit_price: number;
};

const productSelect = `SELECT p.id, p.slug, p.name, p.category, p.category_label, p.description, p.price,
  p.weight, p.image, p.badge, p.featured, p.age_restricted, p.cod_available,
  c.cod_available AS category_cod_available, p.image_data IS NOT NULL AS has_image_data, p.sort_order, p.stock
  FROM products p INNER JOIN product_categories c ON c.slug = p.category`;

function createOrderId() {
  return `MK${Date.now().toString(36).toUpperCase()}${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

function imageAssetPath(path: string) {
  const filename = path.match(/([^/]+\.(?:avif|gif|jpe?g|png|svg|webp))$/i)?.[1];
  if (!filename || !(path.startsWith("/products/") || path.startsWith("/assets/products/"))) return path;
  const folder = filename.slice(0, filename.lastIndexOf("."));
  return `/exported-images/${folder}/${filename}`;
}

const productFromRow = (row: ProductRow): Product => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  category: row.category,
  categoryLabel: row.category_label,
  description: row.description,
  price: Number(row.price),
  weight: row.weight,
  image: row.has_image_data ? `/api/images/products/${row.id}` : imageAssetPath(row.image),
  ...(row.badge ? { badge: row.badge } : {}),
  featured: Boolean(row.featured),
  stock: Number(row.stock),
  ageRestricted: Boolean(row.age_restricted),
  codAvailable: Boolean(row.cod_available),
  categoryCodAvailable: Boolean(row.category_cod_available),
});

function orderFromRows(row: OrderRow, itemRows: ItemRow[]): Order {
  return {
    id: row.id,
    customer: {
      name: row.customer_name,
      phone: row.customer_phone,
      email: row.customer_email,
      address: row.address,
      city: row.city,
      pincode: row.pincode,
    },
    items: itemRows.map((item): OrderItem => ({
      productId: item.product_id,
      name: item.product_name,
      image: imageAssetPath(item.product_image),
      quantity: Number(item.quantity),
      price: Number(item.unit_price),
    })),
    subtotal: Number(row.subtotal),
    shipping: Number(row.shipping),
    total: Number(row.total),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    ...(row.payment_provider ? { paymentProvider: row.payment_provider } : {}),
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function categoryFromRow(row: CategoryRow): Category {
  return {
    slug: row.slug,
    name: row.name,
    image: row.has_image_data ? `/api/images/categories/${row.slug}` : imageAssetPath(row.image),
    codAvailable: Boolean(row.cod_available),
  };
}

async function ordersFromRows(rows: OrderRow[]) {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => "?").join(",");
  const [items] = await getDatabase().query<ItemRow[]>(
    `SELECT order_id, product_id, product_name, product_image, quantity, unit_price
     FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id`,
    ids,
  );
  return rows.map((row) => orderFromRows(row, items.filter((item) => item.order_id === row.id)));
}

export async function getProducts() {
  const [rows] = await getDatabase().query<ProductRow[]>(
    `${productSelect} ORDER BY p.sort_order, p.name`,
  );
  return rows.map(productFromRow);
}

export async function getCategories() {
  const [rows] = await getDatabase().query<CategoryRow[]>(
    "SELECT slug, name, image, image_data IS NOT NULL AS has_image_data, sort_order, cod_available FROM product_categories ORDER BY sort_order, name",
  );
  return rows.map(categoryFromRow);
}

export async function getCategoryBySlug(slug: string) {
  const [rows] = await getDatabase().execute<CategoryRow[]>(
    "SELECT slug, name, image, image_data IS NOT NULL AS has_image_data, sort_order, cod_available FROM product_categories WHERE slug = ? LIMIT 1",
    [slug],
  );
  return rows[0] ? categoryFromRow(rows[0]) : null;
}

export async function getProductImage(id: string) {
  const [rows] = await getDatabase().execute<ImageRow[]>(
    "SELECT image_data, image_mime_type FROM products WHERE id = ? AND image_data IS NOT NULL LIMIT 1",
    [id],
  );
  return rows[0] ? { data: rows[0].image_data, mimeType: rows[0].image_mime_type } : null;
}

export async function getCategoryImage(slug: string) {
  const [rows] = await getDatabase().execute<ImageRow[]>(
    "SELECT image_data, image_mime_type FROM product_categories WHERE slug = ? AND image_data IS NOT NULL LIMIT 1",
    [slug],
  );
  return rows[0] ? { data: rows[0].image_data, mimeType: rows[0].image_mime_type } : null;
}

export async function getOrders() {
  const [rows] = await getDatabase().query<OrderRow[]>("SELECT * FROM orders ORDER BY created_at DESC");
  return ordersFromRows(rows);
}

export async function getCustomerOrders(email: string) {
  const [rows] = await getDatabase().execute<OrderRow[]>(
    "SELECT * FROM orders WHERE customer_email = ? ORDER BY created_at DESC",
    [email],
  );
  return ordersFromRows(rows);
}

export async function getOrderById(id: string) {
  const [rows] = await getDatabase().execute<OrderRow[]>("SELECT * FROM orders WHERE id = ? LIMIT 1", [id]);
  return (await ordersFromRows(rows))[0] ?? null;
}

export async function getCheckoutPaymentInfo(id: string) {
  const [rows] = await getDatabase().execute<(RowDataPacket & {
    id: string; total: number; payment_method: "razorpay" | "upi"; payment_provider: "razorpay";
    provider_order_id: string | null; provider_payment_id: string | null;
    order_id: string | null; status: "pending" | "completed" | "failed";
  })[]>(
    `SELECT id, total, payment_method, payment_provider, provider_order_id, provider_payment_id, order_id, status
     FROM checkout_sessions WHERE id = ? LIMIT 1`,
    [id],
  );
  const row = rows[0];
  return row ? {
    id: row.id,
    total: Number(row.total),
    paymentMethod: row.payment_method,
    paymentProvider: row.payment_provider,
    providerOrderId: row.provider_order_id,
    providerPaymentId: row.provider_payment_id,
    orderId: row.order_id,
    status: row.status,
  } : null;
}

export async function getCheckoutPaymentInfoByProviderOrderId(providerOrderId: string) {
  const [rows] = await getDatabase().execute<(RowDataPacket & {
    id: string; total: number; payment_method: "razorpay" | "upi"; payment_provider: "razorpay";
    provider_order_id: string | null; provider_payment_id: string | null;
    order_id: string | null; status: "pending" | "completed" | "failed";
  })[]>(
    `SELECT id, total, payment_method, payment_provider, provider_order_id, provider_payment_id, order_id, status
     FROM checkout_sessions WHERE provider_order_id = ? LIMIT 1`,
    [providerOrderId],
  );
  const row = rows[0];
  return row ? {
    id: row.id,
    total: Number(row.total),
    paymentMethod: row.payment_method,
    paymentProvider: row.payment_provider,
    providerOrderId: row.provider_order_id,
    providerPaymentId: row.provider_payment_id,
    orderId: row.order_id,
    status: row.status,
  } : null;
}

export async function setCheckoutProviderOrderId(id: string, providerOrderId: string) {
  const [result] = await getDatabase().execute(
    `UPDATE checkout_sessions SET provider_order_id = ?
     WHERE id = ? AND status = 'pending' AND provider_order_id IS NULL`,
    [providerOrderId, id],
  );
  if (!("affectedRows" in result) || result.affectedRows !== 1) {
    throw new Error("The payment session could not be attached to this checkout.");
  }
}

export async function completeCheckoutSession(input: {
  sessionId: string;
  providerOrderId: string;
  providerPaymentId: string;
}) {
  const connection = await getDatabase().getConnection();
  try {
    await connection.beginTransaction();
    const [sessions] = await connection.execute<CheckoutSessionRow[]>(
      "SELECT * FROM checkout_sessions WHERE id = ? FOR UPDATE",
      [input.sessionId],
    );
    const session = sessions[0];
    if (!session || session.provider_order_id !== input.providerOrderId) {
      throw new Error("The payment does not match this checkout.");
    }
    if (session.status === "completed") {
      if (session.provider_payment_id !== input.providerPaymentId || !session.order_id) {
        throw new Error("This checkout already has a different payment.");
      }
      await connection.commit();
      return { orderId: session.order_id, created: false };
    }
    if (session.status !== "pending") throw new Error("This checkout is no longer awaiting payment.");

    const [items] = await connection.execute<CheckoutSessionItemRow[]>(
      `SELECT product_id, product_name, product_image, quantity, unit_price
       FROM checkout_session_items WHERE checkout_session_id = ? ORDER BY id`,
      [input.sessionId],
    );
    if (!items.length) throw new Error("This checkout has no items.");

    const orderId = createOrderId();
    await connection.execute(
      "INSERT INTO customers (email, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)",
      [session.customer_email, session.customer_name],
    );
    await connection.execute(
      `INSERT INTO orders
       (id, customer_email, customer_name, customer_phone, address, city, pincode, subtotal, shipping, total,
        payment_method, payment_status, payment_provider, provider_order_id, provider_payment_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, 'pending')`,
      [
        orderId, session.customer_email, session.customer_name, session.customer_phone, session.address,
        session.city, session.pincode, session.subtotal, session.shipping, session.total,
        session.payment_method, session.payment_provider, input.providerOrderId, input.providerPaymentId,
      ],
    );
    for (const item of items) {
      await connection.execute(
        `INSERT INTO order_items (order_id, product_id, product_name, product_image, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [orderId, item.product_id, item.product_name, item.product_image, item.quantity, item.unit_price],
      );
    }
    await connection.execute(
      `UPDATE checkout_sessions
       SET status = 'completed', order_id = ?, provider_payment_id = ?
       WHERE id = ? AND status = 'pending'`,
      [orderId, input.providerPaymentId, input.sessionId],
    );
    await connection.commit();
    return { orderId, created: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function failCheckoutSession(id: string) {
  const connection = await getDatabase().getConnection();
  try {
    await connection.beginTransaction();
    const [sessions] = await connection.execute<(RowDataPacket & { status: CheckoutSessionRow["status"] })[]>(
      "SELECT status FROM checkout_sessions WHERE id = ? FOR UPDATE",
      [id],
    );
    const session = sessions[0];
    if (!session) throw new Error("Checkout session not found.");
    if (session.status === "completed") throw new Error("A paid checkout cannot be marked as failed.");
    if (session.status === "failed") {
      await connection.commit();
      return;
    }

    const [items] = await connection.execute<(RowDataPacket & { product_id: string; quantity: number })[]>(
      "SELECT product_id, quantity FROM checkout_session_items WHERE checkout_session_id = ?",
      [id],
    );
    for (const item of items) {
      await connection.execute("UPDATE products SET stock = stock + ? WHERE id = ?", [item.quantity, item.product_id]);
    }
    await connection.execute("UPDATE checkout_sessions SET status = 'failed' WHERE id = ?", [id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function getWishlistProductIds(email: string) {
  const [rows] = await getDatabase().execute<(RowDataPacket & { product_id: string })[]>(
    "SELECT product_id FROM customer_wishlist WHERE customer_email = ? ORDER BY created_at DESC",
    [email],
  );
  return rows.map((row) => row.product_id);
}

export async function createCheckoutSession(input: {
  customer: Order["customer"];
  items: Pick<OrderItem, "productId" | "quantity">[];
  expectedPrices?: Record<string, number>;
  paymentMethod: "razorpay" | "upi";
  ageConfirmed?: boolean;
}) {
  const connection = await getDatabase().getConnection();
  try {
    await connection.beginTransaction();
    const inventory: { product: Product; quantity: number }[] = [];
    for (const item of input.items) {
      const [rows] = await connection.execute<ProductRow[]>(
        `${productSelect} WHERE p.id = ? FOR UPDATE`,
        [item.productId],
      );
      const product = rows[0] && productFromRow(rows[0]);
      if (!product || !Number.isInteger(item.quantity) || item.quantity < 1 || product.stock < item.quantity) {
        throw new Error("One of the selected products is no longer available in that quantity.");
      }
      if (input.expectedPrices?.[product.id] !== undefined && input.expectedPrices[product.id] !== product.price) {
        throw new Error(`${product.name} price has changed. Please refresh your bag and try again.`);
      }
      if (product.ageRestricted && !input.ageConfirmed) {
        throw new Error("Please confirm that you meet the age requirement for restricted products.");
      }
      inventory.push({ product, quantity: item.quantity });
    }

    const subtotal = inventory.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
    const shipping = subtotal >= 499 ? 0 : 40;
    const id = randomUUID();
    const customer = { ...input.customer, email: input.customer.email.toLowerCase() };
    await connection.execute(
      `INSERT INTO checkout_sessions
       (id, customer_email, customer_name, customer_phone, address, city, pincode, subtotal, shipping, total, payment_method)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, customer.email, customer.name, customer.phone, customer.address, customer.city, customer.pincode,
        subtotal, shipping, subtotal + shipping, input.paymentMethod,
      ],
    );
    for (const item of inventory) {
      await connection.execute("UPDATE products SET stock = stock - ? WHERE id = ?", [item.quantity, item.product.id]);
      await connection.execute(
        `INSERT INTO checkout_session_items
         (checkout_session_id, product_id, product_name, product_image, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, item.product.id, item.product.name, item.product.image, item.quantity, item.product.price],
      );
    }
    await connection.commit();
    return { id, total: subtotal + shipping };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function placeOrder(input: {
  customer: Order["customer"];
  items: Pick<OrderItem, "productId" | "quantity">[];
  expectedPrices?: Record<string, number>;
  paymentMethod: "cod";
  ageConfirmed?: boolean;
}) {
  const db = getDatabase();
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const inventory: { product: Product; quantity: number }[] = [];
    for (const item of input.items) {
      const [rows] = await connection.execute<ProductRow[]>(
        `${productSelect} WHERE p.id = ? FOR UPDATE`,
        [item.productId],
      );
      const product = rows[0] && productFromRow(rows[0]);
      if (!product || product.stock < item.quantity) {
        throw new Error("One of the selected products is no longer available in that quantity.");
      }
      if (input.expectedPrices?.[product.id] !== undefined && input.expectedPrices[product.id] !== product.price) {
        throw new Error(`${product.name} price has changed. Please refresh your bag and try again.`);
      }
      if (product.ageRestricted && !input.ageConfirmed) {
        throw new Error("Please confirm that you meet the age requirement for restricted products.");
      }
      if (!product.codAvailable || !product.categoryCodAvailable) {
        throw new Error("Cash on delivery is unavailable for one or more items in your bag. Choose Razorpay or remove those items.");
      }
      inventory.push({ product, quantity: item.quantity });
    }

    const subtotal = inventory.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
    const shipping = subtotal >= 499 ? 0 : 40;
    const id = createOrderId();
    const createdAt = new Date().toISOString();
    const order: Order = {
      id,
      customer: { ...input.customer, email: input.customer.email.toLowerCase() },
      items: inventory.map(({ product, quantity }) => ({
        productId: product.id, name: product.name, image: product.image, quantity, price: product.price,
      })),
      subtotal,
      shipping,
      total: subtotal + shipping,
      paymentMethod: input.paymentMethod,
      paymentStatus: "not_required",
      status: "pending",
      createdAt,
    };

    await connection.execute(
      "INSERT INTO customers (email, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)",
      [order.customer.email, order.customer.name],
    );
    await connection.execute(
      `INSERT INTO orders
       (id, customer_email, customer_name, customer_phone, address, city, pincode, subtotal, shipping, total, payment_method,
        payment_status, payment_provider, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        id, order.customer.email, order.customer.name, order.customer.phone, order.customer.address,
        order.customer.city, order.customer.pincode, subtotal, shipping, subtotal + shipping,
        order.paymentMethod, order.paymentStatus, null,
      ],
    );
    for (const item of inventory) {
      await connection.execute("UPDATE products SET stock = stock - ? WHERE id = ?", [item.quantity, item.product.id]);
      await connection.execute(
        "INSERT INTO order_items (order_id, product_id, product_name, product_image, quantity, unit_price) VALUES (?, ?, ?, ?, ?, ?)",
        [id, item.product.id, item.product.name, item.product.image, item.quantity, item.product.price],
      );
    }
    await connection.commit();
    return order;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateOrderStatus(id: string, status: Order["status"]) {
  const connection = await getDatabase().getConnection();
  try {
    await connection.beginTransaction();
    const [orderRows] = await connection.execute<OrderRow[]>("SELECT * FROM orders WHERE id = ? FOR UPDATE", [id]);
    const row = orderRows[0];
    if (!row) throw new Error("Order not found.");
    if (status !== "cancelled" && row.payment_method !== "cod" && row.payment_status !== "paid") {
      throw new Error("An online order cannot be fulfilled until its payment is confirmed.");
    }
    const [itemRows] = await connection.execute<ItemRow[]>(
      "SELECT order_id, product_id, product_name, product_image, quantity, unit_price FROM order_items WHERE order_id = ?",
      [id],
    );
    if (row.status !== "cancelled" && status === "cancelled") {
      for (const item of itemRows) {
        await connection.execute("UPDATE products SET stock = stock + ? WHERE id = ?", [item.quantity, item.product_id]);
      }
    } else if (row.status === "cancelled" && status !== "cancelled") {
      for (const item of itemRows) {
        const [products] = await connection.execute<(ProductRow & RowDataPacket)[]>(
          `${productSelect} WHERE id = ? FOR UPDATE`,
          [item.product_id],
        );
        if (!products[0] || Number(products[0].stock) < Number(item.quantity)) {
          throw new Error(`${item.product_name} does not have enough stock to reopen this order.`);
        }
        await connection.execute("UPDATE products SET stock = stock - ? WHERE id = ?", [item.quantity, item.product_id]);
      }
    }
    await connection.execute("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
    await connection.commit();
    return {
      order: orderFromRows({ ...row, status } as OrderRow, itemRows),
      previousStatus: row.status,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function createProduct(
  product: Omit<Product, "id" | "slug" | "categoryCodAvailable">,
  imageUpload?: { data: Buffer; mimeType: string },
) {
  const db = getDatabase();
  const id = randomUUID();
  const slugBase = product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 140) || "product";
  const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;
  const [categoryRows] = await db.execute<(CategoryRow & RowDataPacket)[]>(
    "SELECT slug, name, image, image_data IS NOT NULL AS has_image_data, sort_order, cod_available FROM product_categories WHERE slug = ? LIMIT 1",
    [product.category],
  );
  const category = categoryRows[0];
  if (!category) throw new Error("Choose a valid product category.");
  const [sortRows] = await db.query<(RowDataPacket & { next_order: number })[]>(
    "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM products",
  );
  await db.execute(
    `INSERT INTO products
     (id, slug, name, category, category_label, description, price, weight, image, badge, featured, age_restricted,
      cod_available, image_data, image_mime_type, sort_order, stock)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, slug, product.name, product.category, category.name, product.description, product.price,
      product.weight, product.image, product.badge || null, Number(product.featured), Number(product.ageRestricted), Number(product.codAvailable),
      imageUpload?.data ?? null, imageUpload?.mimeType ?? null, Number(sortRows[0].next_order), product.stock,
    ],
  );
  const [rows] = await db.execute<ProductRow[]>(`${productSelect} WHERE id = ?`, [id]);
  return productFromRow(rows[0]);
}

export async function updateProduct(
  id: string,
  changes: Omit<Product, "id" | "slug" | "categoryCodAvailable">,
  imageUpload?: { data: Buffer; mimeType: string },
) {
  const db = getDatabase();
  const [categoryRows] = await db.execute<(CategoryRow & RowDataPacket)[]>(
    "SELECT slug, name, image, image_data IS NOT NULL AS has_image_data, sort_order, cod_available FROM product_categories WHERE slug = ? LIMIT 1",
    [changes.category],
  );
  const category = categoryRows[0];
  if (!category) throw new Error("Choose a valid product category.");
  const [result] = await getDatabase().execute(
    `UPDATE products
     SET name = ?, category = ?, category_label = ?, description = ?, price = ?, weight = ?, image = ?,
         badge = ?, featured = ?, age_restricted = ?, cod_available = ?, stock = ?,
         image_data = COALESCE(?, image_data), image_mime_type = COALESCE(?, image_mime_type)
     WHERE id = ?`,
    [
      changes.name, changes.category, category.name, changes.description, changes.price, changes.weight,
      changes.image, changes.badge || null, Number(changes.featured), Number(changes.ageRestricted),
      Number(changes.codAvailable), changes.stock,
      imageUpload?.data ?? null, imageUpload?.mimeType ?? null, id,
    ],
  );
  if (!("affectedRows" in result)) throw new Error("Product could not be updated.");
  const [rows] = await db.execute<ProductRow[]>(`${productSelect} WHERE id = ?`, [id]);
  if (!rows[0]) throw new Error("Product not found.");
  return productFromRow(rows[0]);
}

export async function createCategory(input: {
  name: string;
  imageUpload: { data: Buffer; mimeType: string };
  codAvailable: boolean;
}) {
  const slugBase = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "category";
  const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;
  const db = getDatabase();
  const [sortRows] = await db.query<(RowDataPacket & { next_order: number })[]>(
    "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM product_categories",
  );
  await db.execute(
    `INSERT INTO product_categories (slug, name, image, image_data, image_mime_type, cod_available, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [slug, input.name, `/api/images/categories/${slug}`, input.imageUpload.data, input.imageUpload.mimeType, Number(input.codAvailable), sortRows[0].next_order],
  );
  const category = await getCategoryBySlug(slug);
  if (!category) throw new Error("The new category could not be loaded.");
  return category;
}

export async function updateCategory(
  slug: string,
  input: { name: string; codAvailable: boolean; imageUpload?: { data: Buffer; mimeType: string } },
) {
  const connection = await getDatabase().getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<CategoryRow[]>(
      "SELECT slug, name, image, image_data IS NOT NULL AS has_image_data, sort_order, cod_available FROM product_categories WHERE slug = ? FOR UPDATE",
      [slug],
    );
    const current = rows[0];
    if (!current) throw new Error("Category not found.");
    await connection.execute(
      `UPDATE product_categories
       SET name = ?, image = ?, image_data = COALESCE(?, image_data),
           image_mime_type = COALESCE(?, image_mime_type), cod_available = ?
       WHERE slug = ?`,
      [
        input.name,
        input.imageUpload ? `/api/images/categories/${slug}` : current.image,
        input.imageUpload?.data ?? null,
        input.imageUpload?.mimeType ?? null,
        Number(input.codAvailable),
        slug,
      ],
    );
    await connection.execute(
      "UPDATE products SET category_label = ? WHERE category = ?",
      [input.name, slug],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const category = await getCategoryBySlug(slug);
  if (!category) throw new Error("The updated category could not be loaded.");
  return category;
}

export async function deleteCategory(slug: string) {
  const db = getDatabase();
  const [products] = await db.execute<(RowDataPacket & { id: string })[]>(
    "SELECT id FROM products WHERE category = ? LIMIT 1",
    [slug],
  );
  if (products.length) throw new Error("Remove or reassign this category’s products before deleting it.");
  const [categories] = await db.query<(RowDataPacket & { count: number })[]>(
    "SELECT COUNT(*) AS count FROM product_categories",
  );
  if (Number(categories[0]?.count) <= 1) throw new Error("At least one category must remain.");

  const [result] = await db.execute("DELETE FROM product_categories WHERE slug = ?", [slug]);
  if (!("affectedRows" in result) || result.affectedRows === 0) throw new Error("Category not found.");
}

export async function deleteProduct(id: string) {
  const [activeCheckouts] = await getDatabase().execute<(RowDataPacket & { id: string })[]>(
    `SELECT cs.id FROM checkout_sessions cs
     INNER JOIN checkout_session_items csi ON csi.checkout_session_id = cs.id
     WHERE cs.status = 'pending' AND csi.product_id = ? LIMIT 1`,
    [id],
  );
  if (activeCheckouts.length) throw new Error("This product is reserved by a pending payment checkout.");
  const [result] = await getDatabase().execute("DELETE FROM products WHERE id = ?", [id]);
  if (!("affectedRows" in result) || result.affectedRows === 0) throw new Error("Product not found.");
}
