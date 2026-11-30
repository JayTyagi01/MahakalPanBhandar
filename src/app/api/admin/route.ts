import { NextResponse } from "next/server";
import { getAuthIdentity } from "@/lib/auth";
import { createProduct, deleteProduct, getCategories, getOrders, getProducts, updateOrderStatus, updateProduct } from "@/lib/store";
import { initialProducts, type Category, type Order, type Product } from "@/lib/catalog";
import { readImageUpload, type ImageUpload } from "@/lib/image-upload";
import { sendOrderStatusNotifications } from "@/lib/order-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProductChanges = Omit<Product, "id" | "slug" | "categoryCodAvailable">;

function parseProductChanges(value: unknown, categories: Category[]): ProductChanges | null {
  if (!value || typeof value !== "object") return null;
  const product = value as Record<string, unknown>;
  const name = typeof product.name === "string" ? product.name.trim() : "";
  const category = typeof product.category === "string" ? product.category : "";
  const description = typeof product.description === "string" ? product.description.trim() : "";
  const weight = typeof product.weight === "string" ? product.weight.trim() : "";
  const image = typeof product.image === "string" ? product.image : "";
  const badge = typeof product.badge === "string" ? product.badge.trim() : "";
  const matchedCategory = categories.find((item) => item.slug === category);
  const price = Number(product.price);
  const stock = Number(product.stock);
  const validImage = initialProducts.some((item) => item.image === image)
    || /^\/api\/images\/products\/[a-f0-9-]{36}$/i.test(image);
  if (name.length < 2 || name.length > 160 || !matchedCategory
    || description.length < 5 || description.length > 2000 || weight.length < 1 || weight.length > 80
    || !validImage || badge.length > 100
    || (product.badge !== undefined && typeof product.badge !== "string")
    || !Number.isInteger(price) || price < 1 || price > 100000
    || !Number.isInteger(stock) || stock < 0 || stock > 100000
    || typeof product.featured !== "boolean" || typeof product.ageRestricted !== "boolean"
    || typeof product.codAvailable !== "boolean") {
    return null;
  }
  return {
    name, category, categoryLabel: matchedCategory.name, description, weight, image, badge, price, stock,
    featured: product.featured, ageRestricted: product.ageRestricted, codAvailable: product.codAvailable,
  };
}

async function readAdminBody(request: Request): Promise<{ body: Record<string, unknown>; imageUpload?: ImageUpload }> {
  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    const formData = await request.formData();
    const payload = formData.get("payload");
    if (typeof payload !== "string") throw new Error("Please check the product details and try again.");
    const body = JSON.parse(payload) as Record<string, unknown>;
    const imageUpload = await readImageUpload(formData);
    return { body, ...(imageUpload ? { imageUpload } : {}) };
  }
  return { body: await request.json() as Record<string, unknown> };
}

export async function GET() {
  if (!await getAuthIdentity("admin")) return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  try {
    const [orders, products, categories] = await Promise.all([getOrders(), getProducts(), getCategories()]);
    return NextResponse.json({ orders, products, categories });
  } catch (error) {
    console.error("Could not load the admin dashboard.", error);
    return NextResponse.json({ error: "We couldn’t load the dashboard data." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!await getAuthIdentity("admin")) return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  let body: Record<string, unknown>;
  let imageUpload: ImageUpload | undefined;
  try {
    ({ body, imageUpload } = await readAdminBody(request));
  } catch {
    return NextResponse.json({ error: "Please check your changes and image, then try again." }, { status: 400 });
  }
  try {
    if (body.action === "order-status") {
      const id = typeof body.id === "string" ? body.id : "";
      const validStatuses: Order["status"][] = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];
      if (!id || !validStatuses.includes(body.status as Order["status"])) {
        return NextResponse.json({ error: "That order update is not valid." }, { status: 400 });
      }
      const result = await updateOrderStatus(id, body.status as Order["status"]);
      if (result.previousStatus !== result.order.status) {
        await sendOrderStatusNotifications(result.order);
      }
      return NextResponse.json({ order: result.order });
    }
    if (body.action === "product") {
      const id = typeof body.id === "string" ? body.id : "";
      const categories = await getCategories();
      const changes = parseProductChanges(body.product, categories);
      if (!id || !changes) return NextResponse.json({ error: "Enter valid product details before saving." }, { status: 400 });
      return NextResponse.json({ product: await updateProduct(id, changes, imageUpload) });
    }
    return NextResponse.json({ error: "That dashboard action is not supported." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "We couldn’t save those changes.";
    const status = message.endsWith("not found.") ? 404
      : message.includes("does not have enough stock") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: Request) {
  if (!await getAuthIdentity("admin")) return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  let body: Record<string, unknown>;
  let imageUpload: ImageUpload | undefined;
  try {
    ({ body, imageUpload } = await readAdminBody(request));
  } catch {
    return NextResponse.json({ error: "Please check the product details and image, then try again." }, { status: 400 });
  }
  const categories = await getCategories();
  const product = parseProductChanges(body.product, categories);
  if (body.action !== "product" || !product) {
    return NextResponse.json({ error: "Enter valid product details before adding it." }, { status: 400 });
  }
  try {
    return NextResponse.json({ product: await createProduct(product, imageUpload) }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "A product with those details already exists. Please try again." }, { status: 409 });
    }
    console.error("Could not create product.", error);
    return NextResponse.json({ error: "We couldn’t add that product." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!await getAuthIdentity("admin")) return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Please choose a product to remove." }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Please choose a product to remove." }, { status: 400 });
  try {
    await deleteProduct(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json({ error: "This product is part of an order and cannot be removed without affecting order history." }, { status: 409 });
    }
    if (error instanceof Error && error.message.includes("pending payment checkout")) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Error && error.message === "Product not found.") {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("Could not remove product.", error);
    return NextResponse.json({ error: "We couldn’t remove that product." }, { status: 500 });
  }
}
