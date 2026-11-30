import { NextResponse } from "next/server";
import { getOrderById } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { reference?: unknown; phone?: unknown };
  try {
    body = await request.json() as { reference?: unknown; phone?: unknown };
  } catch {
    return NextResponse.json({ error: "Enter your order reference and mobile number." }, { status: 400 });
  }
  const reference = typeof body.reference === "string" ? body.reference.trim().toUpperCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.replace(/\s+/g, "") : "";
  if (!/^MK[A-Z0-9]{8,20}$/.test(reference) || !/^[6-9]\d{9}$/.test(phone)) {
    return NextResponse.json({ error: "Enter a valid order reference and 10-digit mobile number." }, { status: 400 });
  }
  try {
    const order = await getOrderById(reference);
    if (order && order.customer.phone !== phone) {
      return NextResponse.json({ error: "We couldn’t find that order. Check your details and try again." }, { status: 404 });
    }
    if (!order) return NextResponse.json({ error: "We couldn’t find that order. Check your details and try again." }, { status: 404 });
    return NextResponse.json({
      order: {
        id: order.id,
        status: order.status,
        createdAt: order.createdAt,
        items: order.items.map((item) => ({ name: item.name, quantity: item.quantity })),
        total: order.total,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        city: order.customer.city,
        pincode: order.customer.pincode,
      },
    });
  } catch (error) {
    console.error("Could not look up an order.", error);
    return NextResponse.json({ error: "We couldn’t check your order right now. Please try again." }, { status: 500 });
  }
}
