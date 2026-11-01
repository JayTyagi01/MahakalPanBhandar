import { NextResponse } from "next/server";
import { getAuthIdentity } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { getWishlistProductIds } from "@/lib/store";
import type { RowDataPacket } from "mysql2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await getAuthIdentity("customer");
    if (!identity) return NextResponse.json({ error: "Sign in to save your favourites." }, { status: 401 });
    return NextResponse.json({ ids: await getWishlistProductIds(identity.email) });
  } catch (error) {
    console.error("Could not load the customer wishlist.", error);
    return NextResponse.json({ error: "We couldn’t load your wishlist right now." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let productId: unknown;
  try {
    productId = (await request.json() as { productId?: unknown }).productId;
  } catch {
    return NextResponse.json({ error: "Choose a product to save." }, { status: 400 });
  }
  if (typeof productId !== "string" || productId.length > 100) {
    return NextResponse.json({ error: "Choose a valid product to save." }, { status: 400 });
  }
  try {
    const identity = await getAuthIdentity("customer");
    if (!identity) return NextResponse.json({ error: "Sign in to save your favourites." }, { status: 401 });
    const [products] = await getDatabase().execute<(RowDataPacket & { id: string })[]>(
      "SELECT id FROM products WHERE id = ? LIMIT 1",
      [productId],
    );
    if (!products[0]) return NextResponse.json({ error: "That product is no longer available." }, { status: 404 });
    await getDatabase().execute(
      "INSERT IGNORE INTO customer_wishlist (customer_email, product_id) VALUES (?, ?)",
      [identity.email, productId],
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not save a wishlist item.", error);
    return NextResponse.json({ error: "We couldn’t save that favourite right now." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const productId = new URL(request.url).searchParams.get("productId") || "";
  if (!productId || productId.length > 100) return NextResponse.json({ error: "Choose a valid product." }, { status: 400 });
  try {
    const identity = await getAuthIdentity("customer");
    if (!identity) return NextResponse.json({ error: "Sign in to edit your favourites." }, { status: 401 });
    await getDatabase().execute("DELETE FROM customer_wishlist WHERE customer_email = ? AND product_id = ?", [identity.email, productId]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not remove a wishlist item.", error);
    return NextResponse.json({ error: "We couldn’t update your wishlist right now." }, { status: 500 });
  }
}
