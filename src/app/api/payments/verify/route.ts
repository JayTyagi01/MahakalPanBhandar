import { NextResponse } from "next/server";
import { completeCheckoutSession, getCheckoutPaymentInfo, getOrderById } from "@/lib/store";
import { verifyRazorpayCapturedPayment, verifyRazorpaySignature } from "@/lib/payments";
import { sendOrderCreatedNotifications } from "@/lib/order-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Please retry payment verification." }, { status: 400 });
  }

  const checkoutSessionId = typeof body.checkoutSessionId === "string" ? body.checkoutSessionId : "";
  const provider = body.provider;
  if (!checkoutSessionId || provider !== "razorpay") {
    return NextResponse.json({ error: "The payment details are incomplete." }, { status: 400 });
  }

  try {
    const payment = await getCheckoutPaymentInfo(checkoutSessionId);
    if (!payment || payment.paymentProvider !== provider || !payment.providerOrderId) {
      return NextResponse.json({ error: "The payment session does not match this checkout." }, { status: 409 });
    }

    const gatewayOrderId = typeof body.gatewayOrderId === "string" ? body.gatewayOrderId : "";
    const razorpayPaymentId = typeof body.paymentId === "string" ? body.paymentId : "";
    const signature = typeof body.signature === "string" ? body.signature : "";
    if (!gatewayOrderId || !razorpayPaymentId || gatewayOrderId !== payment.providerOrderId
      || !verifyRazorpaySignature({ gatewayOrderId, paymentId: razorpayPaymentId, signature })) {
      return NextResponse.json({ error: "Razorpay could not verify this payment." }, { status: 400 });
    }
    const captured = await verifyRazorpayCapturedPayment({
      paymentId: razorpayPaymentId,
      gatewayOrderId,
      expectedAmount: payment.total,
    });
    if (!captured) return NextResponse.json({ error: "Razorpay has not confirmed a captured payment yet." }, { status: 409 });

    const completion = await completeCheckoutSession({
      sessionId: checkoutSessionId,
      providerOrderId: payment.providerOrderId,
      providerPaymentId: razorpayPaymentId,
    });
    const order = await getOrderById(completion.orderId);
    if (!order) throw new Error("The confirmed order could not be loaded.");
    if (completion.created) await sendOrderCreatedNotifications(order);
    return NextResponse.json({ order });
  } catch (error) {
    console.error("Could not verify an online payment.", error);
    return NextResponse.json({ error: "We couldn’t verify the payment. Please contact the shop before retrying." }, { status: 500 });
  }
}
