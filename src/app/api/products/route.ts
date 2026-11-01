import { NextResponse } from "next/server";
import { getProducts } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ products: await getProducts() });
  } catch (error) {
    console.error("Could not load products.", error);
    return NextResponse.json({ error: "We couldn’t load the collection right now." }, { status: 500 });
  }
}
