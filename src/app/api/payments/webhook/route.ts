import { NextResponse } from "next/server";
import { completeCheckoutSession, getCheckoutPaymentInfoByProviderOrderId, getOrderById } from "@/lib/store";
import { verifyRazorpayCapturedPayment, verifyRazorpayWebhookSignature } from "@/lib/payments";
import { sendOrderCreatedNotifications } from "@/lib/order-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export async function POST(request: Request) {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Razorpay webhook is not configured." }, { status: 503 });
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 1_000_000) {
    return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Webhook payload could not be read." }, { status: 400 });
  }
  if (Buffer.byteLength(rawBody, "utf8") > 1_000_000) {
    return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  }

  const signature = request.headers.get("x-razorpay-signature") || "";
  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Webhook signature is invalid." }, { status: 401 });
  }

  let event: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    const parsedRecord = record(parsed);
    if (!parsedRecord) throw new Error("Invalid webhook event.");
    event = parsedRecord;
  } catch {
    return NextResponse.json({ error: "Webhook payload is invalid." }, { status: 400 });
  }
  if (event.event !== "payment.captured") {
    return NextResponse.json({ received: true });
  }

  const payload = record(event.payload);
  const payment = record(record(payload?.payment)?.entity);
  const paymentId = typeof payment?.id === "string" ? payment.id : "";
  const gatewayOrderId = typeof payment?.order_id === "string" ? payment.order_id : "";
  if (!paymentId || !gatewayOrderId || payment?.status !== "captured") {
    return NextResponse.json({ error: "Captured payment details are incomplete." }, { status: 400 });
  }

  try {
    const checkout = await getCheckoutPaymentInfoByProviderOrderId(gatewayOrderId);
    if (!checkout) return NextResponse.json({ received: true });
    const captured = await verifyRazorpayCapturedPayment({
      paymentId,
      gatewayOrderId,
      expectedAmount: checkout.total,
    });
    if (!captured) {
      return NextResponse.json({ error: "Razorpay has not confirmed this captured payment." }, { status: 409 });
    }
    const completion = await completeCheckoutSession({
      sessionId: checkout.id,
      providerOrderId: gatewayOrderId,
      providerPaymentId: paymentId,
    });
    if (completion.created) {
      const order = await getOrderById(completion.orderId);
      if (!order) throw new Error("The confirmed order could not be loaded.");
      await sendOrderCreatedNotifications(order);
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Could not process the Razorpay payment webhook.", error);
    return NextResponse.json({ error: "The captured payment could not be recorded." }, { status: 500 });
  }
}
