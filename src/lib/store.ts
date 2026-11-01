import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { getDatabase } from "./db";
import { categories, type Order, type OrderItem, type Product } from "./catalog";

type ProductRow = RowDataPacket & {
  id: string; slug: string; name: string; category: string; category_label: string;
  description: string; price: number; weight: string; image: string; badge: string | null;
  featured: number; sort_order?: number; stock: number;
};
type OrderRow = RowDataPacket & {
  id: string; customer_email: string; customer_name: string; customer_phone: string;
  address: string; city: string; pincode: string; subtotal: number; shipping: number;
  total: number; payment_method: "cod"; status: Order["status"]; created_at: Date | string;
};
type ItemRow = RowDataPacket & {
  order_id: string; product_id: string; product_name: string; product_image: string;
  quantity: number; unit_price: number;
};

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
  image: imageAssetPath(row.image),
  ...(row.badge ? { badge: row.badge } : {}),
  featured: Boolean(row.featured),
  stock: Number(row.stock),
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
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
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
    "SELECT id, slug, name, category, category_label, description, price, weight, image, badge, featured, sort_order, stock FROM products ORDER BY sort_order, name",
  );
  return rows.map(productFromRow);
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

export async function getWishlistProductIds(email: string) {
  const [rows] = await getDatabase().execute<(RowDataPacket & { product_id: string })[]>(
    "SELECT product_id FROM customer_wishlist WHERE customer_email = ? ORDER BY created_at DESC",
    [email],
  );
  return rows.map((row) => row.product_id);
}

export async function placeOrder(input: {
  customer: Order["customer"];
  items: Pick<OrderItem, "productId" | "quantity">[];
  expectedPrices?: Record<string, number>;
}) {
  const db = getDatabase();
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const inventory: { product: Product; quantity: number }[] = [];
    for (const item of input.items) {
      const [rows] = await connection.execute<ProductRow[]>(
        "SELECT id, slug, name, category, category_label, description, price, weight, image, badge, featured, stock FROM products WHERE id = ? FOR UPDATE",
        [item.productId],
      );
      const product = rows[0] && productFromRow(rows[0]);
      if (!product || product.stock < item.quantity) {
        throw new Error("One of the selected products is no longer available in that quantity.");
      }
      if (input.expectedPrices?.[product.id] !== undefined && input.expectedPrices[product.id] !== product.price) {
        throw new Error(`${product.name} price has changed. Please refresh your bag and try again.`);
      }
      inventory.push({ product, quantity: item.quantity });
    }

    const subtotal = inventory.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
    const shipping = subtotal >= 499 ? 0 : 40;
    const id = `MK${Date.now().toString(36).toUpperCase()}${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    const createdAt = new Date().toISOString();
    const order: Order = {
      id,
      customer: { ...input.customer, email: input.customer.email!.toLowerCase() },
      items: inventory.map(({ product, quantity }) => ({
        productId: product.id, name: product.name, image: product.image, quantity, price: product.price,
      })),
      subtotal,
      shipping,
      total: subtotal + shipping,
      paymentMethod: "cod",
      status: "pending",
      createdAt,
    };

    await connection.execute(
      "INSERT INTO customers (email, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)",
      [order.customer.email, order.customer.name],
    );
    await connection.execute(
      `INSERT INTO orders
       (id, customer_email, customer_name, customer_phone, address, city, pincode, subtotal, shipping, total, payment_method, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cod', 'pending')`,
      [id, order.customer.email, order.customer.name, order.customer.phone, order.customer.address, order.customer.city, order.customer.pincode, subtotal, shipping, subtotal + shipping],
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
          "SELECT id, slug, name, category, category_label, description, price, weight, image, badge, featured, stock FROM products WHERE id = ? FOR UPDATE",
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
    return orderFromRows({ ...row, status } as OrderRow, itemRows);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function createProduct(product: Omit<Product, "id" | "slug">) {
  const db = getDatabase();
  const id = randomUUID();
  const slugBase = product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 140) || "product";
  const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;
  const category = categories.find((item) => item.slug === product.category);
  if (!category) throw new Error("Choose a valid product category.");
  const [sortRows] = await db.query<(RowDataPacket & { next_order: number })[]>(
    "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM products",
  );
  await db.execute(
    `INSERT INTO products
     (id, slug, name, category, category_label, description, price, weight, image, badge, featured, sort_order, stock)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, slug, product.name, product.category, category.name, product.description, product.price,
      product.weight, product.image, product.badge || null, Number(product.featured), Number(sortRows[0].next_order), product.stock,
    ],
  );
  const [rows] = await db.execute<ProductRow[]>(
    "SELECT id, slug, name, category, category_label, description, price, weight, image, badge, featured, stock FROM products WHERE id = ?",
    [id],
  );
  return productFromRow(rows[0]);
}

export async function updateProduct(id: string, changes: Omit<Product, "id" | "slug">) {
  const category = categories.find((item) => item.slug === changes.category);
  if (!category) throw new Error("Choose a valid product category.");
  const [result] = await getDatabase().execute(
    `UPDATE products
     SET name = ?, category = ?, category_label = ?, description = ?, price = ?, weight = ?, image = ?,
         badge = ?, featured = ?, stock = ?
     WHERE id = ?`,
    [
      changes.name, changes.category, category.name, changes.description, changes.price, changes.weight,
      changes.image, changes.badge || null, Number(changes.featured), changes.stock, id,
    ],
  );
  if (!("affectedRows" in result)) throw new Error("Product could not be updated.");
  const [rows] = await getDatabase().execute<ProductRow[]>(
    "SELECT id, slug, name, category, category_label, description, price, weight, image, badge, featured, stock FROM products WHERE id = ?",
    [id],
  );
  if (!rows[0]) throw new Error("Product not found.");
  return productFromRow(rows[0]);
}

export async function deleteProduct(id: string) {
  const [result] = await getDatabase().execute("DELETE FROM products WHERE id = ?", [id]);
  if (!("affectedRows" in result) || result.affectedRows === 0) throw new Error("Product not found.");
}
