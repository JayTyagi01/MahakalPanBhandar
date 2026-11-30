import { NextResponse } from "next/server";
import { completeCheckoutSession, failCheckoutSession, getCheckoutPaymentInfo, getOrderById } from "@/lib/store";
import { getRazorpayOrderPayments, verifyRazorpayCapturedPayment } from "@/lib/payments";
import { sendOrderCreatedNotifications } from "@/lib/order-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "The checkout session is incomplete." }, { status: 400 });
  }

  const sessionId = typeof body.checkoutSessionId === "string" ? body.checkoutSessionId : "";
  if (!/^[a-f0-9-]{36}$/i.test(sessionId)) {
    return NextResponse.json({ error: "The checkout session is invalid." }, { status: 400 });
  }

  try {
    const session = await getCheckoutPaymentInfo(sessionId);
    if (!session) return NextResponse.json({ error: "Checkout session not found." }, { status: 404 });
    if (session.status === "completed" && session.orderId) {
      const order = await getOrderById(session.orderId);
      if (!order) throw new Error("The confirmed order could not be loaded.");
      return NextResponse.json({ order });
    }
    if (session.status !== "pending" || !session.providerOrderId) {
      return NextResponse.json({ error: "This checkout is no longer pending." }, { status: 409 });
    }

    const payments = await getRazorpayOrderPayments(session.providerOrderId);
    const capturedPayments = payments.filter((payment) => payment.status === "captured");
    if (capturedPayments.length === 1) {
      const payment = capturedPayments[0];
      const captured = await verifyRazorpayCapturedPayment({
        paymentId: payment.id,
        gatewayOrderId: session.providerOrderId,
        expectedAmount: session.total,
      });
      if (!captured) return NextResponse.json({ error: "Razorpay has not confirmed this payment yet." }, { status: 409 });
      const completion = await completeCheckoutSession({
        sessionId,
        providerOrderId: session.providerOrderId,
        providerPaymentId: payment.id,
      });
      const order = await getOrderById(completion.orderId);
      if (!order) throw new Error("The confirmed order could not be loaded.");
      if (completion.created) await sendOrderCreatedNotifications(order);
      return NextResponse.json({ order });
    }
    if (!capturedPayments.length && payments.every((payment) => payment.status === "failed")) {
      await failCheckoutSession(sessionId);
      return NextResponse.json({ released: true });
    }
    return NextResponse.json({ error: "Payment may still be processing. Please wait before trying checkout again." }, { status: 409 });
  } catch (error) {
    console.error("Could not close the pending payment checkout.", error);
    return NextResponse.json({ error: "We couldn’t confirm the payment status. Please contact the shop before retrying." }, { status: 502 });
  }
}
