import { NextResponse } from "next/server";
import { getAuthIdentity } from "@/lib/auth";
import { createProduct, deleteProduct, getOrders, getProducts, updateOrderStatus, updateProduct } from "@/lib/store";
import { categories, initialProducts, type Order, type Product } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProductChanges = Omit<Product, "id" | "slug">;

function parseProductChanges(value: unknown): ProductChanges | null {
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
  if (name.length < 2 || name.length > 160 || !matchedCategory
    || description.length < 5 || description.length > 2000 || weight.length < 1 || weight.length > 80
    || !initialProducts.some((item) => item.image === image) || badge.length > 100
    || (product.badge !== undefined && typeof product.badge !== "string")
    || !Number.isInteger(price) || price < 1 || price > 100000
    || !Number.isInteger(stock) || stock < 0 || stock > 100000
    || typeof product.featured !== "boolean") {
    return null;
  }
  return { name, category, categoryLabel: matchedCategory.name, description, weight, image, badge, price, stock, featured: product.featured };
}

export async function GET() {
  if (!await getAuthIdentity("admin")) return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  try {
    const [orders, products] = await Promise.all([getOrders(), getProducts()]);
    return NextResponse.json({ orders, products });
  } catch (error) {
    console.error("Could not load the admin dashboard.", error);
    return NextResponse.json({ error: "We couldn’t load the dashboard data." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!await getAuthIdentity("admin")) return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Please check your changes and try again." }, { status: 400 });
  }
  try {
    if (body.action === "order-status") {
      const id = typeof body.id === "string" ? body.id : "";
      const validStatuses: Order["status"][] = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];
      if (!id || !validStatuses.includes(body.status as Order["status"])) {
        return NextResponse.json({ error: "That order update is not valid." }, { status: 400 });
      }
      return NextResponse.json({ order: await updateOrderStatus(id, body.status as Order["status"]) });
    }
    if (body.action === "product") {
      const id = typeof body.id === "string" ? body.id : "";
      const changes = parseProductChanges(body.product);
      if (!id || !changes) return NextResponse.json({ error: "Enter valid product details before saving." }, { status: 400 });
      return NextResponse.json({ product: await updateProduct(id, changes) });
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
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Please check the product details and try again." }, { status: 400 });
  }
  const product = parseProductChanges(body.product);
  if (body.action !== "product" || !product) {
    return NextResponse.json({ error: "Enter valid product details before adding it." }, { status: 400 });
  }
  try {
    return NextResponse.json({ product: await createProduct(product) }, { status: 201 });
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
    if (error instanceof Error && error.message === "Product not found.") {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("Could not remove product.", error);
    return NextResponse.json({ error: "We couldn’t remove that product." }, { status: 500 });
  }
}
