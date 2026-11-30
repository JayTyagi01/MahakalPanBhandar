import { createHmac, timingSafeEqual } from "node:crypto";
import type { Order } from "./catalog";

export type PaymentProvider = NonNullable<Order["paymentProvider"]>;
export type PaymentMethod = Order["paymentMethod"];

export type PaymentAvailability = {
  razorpay: boolean;
  upi: boolean;
};

export function getPaymentAvailability(): PaymentAvailability {
  const razorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  return { razorpay, upi: razorpay };
}

export function getPaymentProvider(method: PaymentMethod): PaymentProvider | null {
  const available = getPaymentAvailability();
  return method !== "cod" && available.razorpay ? "razorpay" : null;
}

async function responseJson(response: Response, provider: string) {
  const data: unknown = await response.json();
  if (!response.ok) throw new Error(`${provider} request failed with status ${response.status}.`);
  if (!data || typeof data !== "object") throw new Error(`${provider} returned an invalid response.`);
  return data as Record<string, unknown>;
}

export async function createRazorpayOrder(input: {
  receiptId: string;
  total: number;
}) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay is not configured.");

  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.total * 100,
      currency: "INR",
      receipt: input.receiptId,
    }),
    cache: "no-store",
  });
  const data = await responseJson(response, "Razorpay");
  if (typeof data.id !== "string" || Number(data.amount) !== input.total * 100) {
    throw new Error("Razorpay returned an order that does not match the requested total.");
  }
  return { keyId, gatewayOrderId: data.id, amount: input.total * 100, currency: "INR" as const };
}

export function verifyRazorpaySignature(input: {
  gatewayOrderId: string;
  paymentId: string;
  signature: string;
}) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !/^[a-f0-9]{64}$/i.test(input.signature)) return false;
  const expected = createHmac("sha256", secret)
    .update(`${input.gatewayOrderId}|${input.paymentId}`)
    .digest();
  const received = Buffer.from(input.signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function verifyRazorpayCapturedPayment(input: {
  paymentId: string;
  gatewayOrderId: string;
  expectedAmount: number;
}) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay is not configured.");
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(input.paymentId)}`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    },
    cache: "no-store",
  });
  const data = await responseJson(response, "Razorpay");
  return data.status === "captured"
    && data.order_id === input.gatewayOrderId
    && Number(data.amount) === input.expectedAmount * 100;
}

export async function getRazorpayOrderPayments(gatewayOrderId: string) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay is not configured.");
  const response = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(gatewayOrderId)}/payments`,
    {
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      },
      cache: "no-store",
    },
  );
  const data = await responseJson(response, "Razorpay");
  if (!Array.isArray(data.items)) throw new Error("Razorpay returned an invalid order payment list.");
  return data.items.map((item) => {
    if (!item || typeof item !== "object"
      || typeof item.id !== "string" || typeof item.status !== "string") {
      throw new Error("Razorpay returned an invalid payment record.");
    }
    return { id: item.id, status: item.status };
  });
}

