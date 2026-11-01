import { NextResponse } from "next/server";
import { verifyEmailCode, type AuthPurpose } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Enter your email and verification code." }, { status: 400 });
  }
  const email = text(body.email).toLowerCase();
  const code = text(body.code);
  const role = body.role;
  const purpose = body.purpose;
  if (!emailPattern.test(email) || email.length > 254 || !/^\d{6}$/.test(code)
    || role !== "customer"
    || (purpose !== "login" && purpose !== "signup")) {
    return NextResponse.json({ error: "Please check your email and six-digit code." }, { status: 400 });
  }
  try {
    const identity = await verifyEmailCode(email, code, "customer", purpose as AuthPurpose);
    return NextResponse.json({ identity });
  } catch (error) {
    const message = error instanceof Error ? error.message : "We couldn’t verify that code.";
    const status = message.includes("wait a minute") ? 429
      : message.includes("expired") || message.includes("Too many") ? 410
        : message.includes("doesn’t match") ? 401
          : message.includes("couldn’t find an account") || message.includes("not allowed") ? 403 : 500;
    if (status === 500) console.error("Could not verify email code.", error);
    return NextResponse.json({ error: message }, { status });
  }
}
