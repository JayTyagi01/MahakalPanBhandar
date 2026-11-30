import { NextResponse } from "next/server";
import { createCheckoutSession, failCheckoutSession, placeOrder, setCheckoutProviderOrderId } from "@/lib/store";
import { createRazorpayOrder, getPaymentProvider } from "@/lib/payments";
import type { Order } from "@/lib/catalog";
import { sendOrderCreatedNotifications } from "@/lib/order-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Please check your order details and try again." }, { status: 400 });
  }

  const name = text(body.name);
  const phone = text(body.phone).replace(/\s+/g, "");
  const email = text(body.email);
  const paymentMethod = body.paymentMethod === undefined ? "cod" : body.paymentMethod;
  const allowedPaymentMethods: Order["paymentMethod"][] = ["cod", "razorpay", "upi"];
  const address = text(body.address);
  const city = text(body.city);
  const pincode = text(body.pincode);
  if (name.length < 2 || name.length > 100 || !/^[6-9]\d{9}$/.test(phone)
    || address.length < 8 || address.length > 300 || city.length < 2 || city.length > 80
    || !/^\d{6}$/.test(pincode) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !allowedPaymentMethods.includes(paymentMethod as Order["paymentMethod"])) {
    return NextResponse.json({ error: "Please enter a valid name, Indian mobile number and complete delivery address." }, { status: 400 });
  }

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) {
    return NextResponse.json({ error: "Your bag is empty or has too many items." }, { status: 400 });
  }

  const requestedItems = new Map<string, number>();
  const expectedPrices: Record<string, number> = {};
  for (const rawItem of body.items) {
    if (!rawItem || typeof rawItem !== "object") {
      return NextResponse.json({ error: "One of the items in your bag is invalid." }, { status: 400 });
    }
    const item = rawItem as Record<string, unknown>;
    const productId = text(item.productId);
    const quantity = Number(item.quantity);
    const expectedPrice = Number(item.price);
    if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 20
      || !Number.isInteger(expectedPrice) || expectedPrice < 1) {
      return NextResponse.json({ error: "One of the items in your bag is no longer available." }, { status: 400 });
    }
    const combinedQuantity = (requestedItems.get(productId) ?? 0) + quantity;
    if (combinedQuantity > 20 || (expectedPrices[productId] !== undefined && expectedPrices[productId] !== expectedPrice)) {
      return NextResponse.json({ error: "Please review the quantities and prices in your bag." }, { status: 400 });
    }
    requestedItems.set(productId, combinedQuantity);
    expectedPrices[productId] = expectedPrice;
  }

  const paymentProvider = paymentMethod === "cod" ? null : getPaymentProvider(paymentMethod as Order["paymentMethod"]);
  if (paymentMethod !== "cod" && !paymentProvider) {
    return NextResponse.json({ error: "That payment method is not configured yet. Please choose another method." }, { status: 503 });
  }

  let checkoutSessionId: string | undefined;
  try {
    const checkoutInput = {
      customer: { name, phone, email: email.toLowerCase(), address, city, pincode },
      items: [...requestedItems].map(([productId, quantity]) => ({ productId, quantity })),
      expectedPrices,
      ageConfirmed: body.ageConfirmed === true,
    };
    if (paymentMethod === "cod") {
      const order = await placeOrder({ ...checkoutInput, paymentMethod: "cod" });
      await sendOrderCreatedNotifications(order);
      return NextResponse.json({ order }, { status: 201 });
    }
    if (!paymentProvider) {
      return NextResponse.json({ error: "That payment method is not configured yet. Please choose another method." }, { status: 503 });
    }

    const session = await createCheckoutSession({
      ...checkoutInput,
      paymentMethod: paymentMethod as "razorpay" | "upi",
    });
    checkoutSessionId = session.id;
    const checkout = await createRazorpayOrder({ receiptId: session.id, total: session.total });
    await setCheckoutProviderOrderId(session.id, checkout.gatewayOrderId);
    return NextResponse.json({
      checkout: { provider: "razorpay", sessionId: session.id, ...checkout },
    }, { status: 201 });
  } catch (error) {
    if (checkoutSessionId) {
      try {
        await failCheckoutSession(checkoutSessionId);
      } catch (failureError) {
        console.error("Could not release stock after checkout setup failed.", failureError);
      }
    }
    const message = error instanceof Error ? error.message : "We couldn’t place that order.";
    const conflict = message.includes("no longer available") || message.includes("price has changed")
      || message.includes("Cash on delivery is unavailable");
    const invalidAgeConfirmation = message.includes("confirm that you meet the age requirement");
    if (!conflict && !invalidAgeConfirmation) console.error("Could not start checkout.", error);
    return NextResponse.json({ error: message }, { status: conflict ? 409 : invalidAgeConfirmation ? 400 : 500 });
  }
}
