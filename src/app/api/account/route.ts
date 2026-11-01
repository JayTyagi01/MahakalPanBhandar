import { NextResponse } from "next/server";
import { getAuthIdentity } from "@/lib/auth";
import { getCustomerOrders } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await getAuthIdentity("customer");
    if (!identity) return NextResponse.json({ error: "Sign in to view your account." }, { status: 401 });
    const orders = await getCustomerOrders(identity.email);
    return NextResponse.json({ identity, orders });
  } catch (error) {
    console.error("Could not load the customer account.", error);
    return NextResponse.json({ error: "We couldn’t load your account right now." }, { status: 500 });
  }
}
