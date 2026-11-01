import { NextResponse } from "next/server";
import { sendLoginCode, type AuthPurpose } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import type { RowDataPacket } from "mysql2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Enter your email and try again." }, { status: 400 });
  }
  const email = text(body.email).toLowerCase();
  const role = body.role;
  const purpose = body.purpose;
  const name = text(body.name);
  if (email.length > 254 || !emailPattern.test(email)
    || role !== "customer"
    || (purpose !== "login" && purpose !== "signup")
    || (name.length > 0 && (name.length < 2 || name.length > 100))
    || (purpose === "signup" && (name.length < 2 || name.length > 100))) {
    return NextResponse.json({ error: "Please check your email and account details." }, { status: 400 });
  }

  try {
    const [rows] = await getDatabase().execute<(RowDataPacket & { email: string })[]>(
      "SELECT email FROM customers WHERE email = ? LIMIT 1",
      [email],
    );
    if (purpose === "signup" && rows[0]) {
      return NextResponse.json({ error: "An account already uses this email. Choose sign in instead." }, { status: 409 });
    }
    await sendLoginCode(email, name || null, "customer", purpose as AuthPurpose);
    return NextResponse.json({ ok: true, message: "If the details are eligible, a verification code is on its way." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "We couldn’t send your verification code.";
    const status = message.startsWith("Please wait") ? 429
      : message.includes("not configured") || message.includes("must contain") ? 503 : 502;
    console.error("Could not send email verification code.", error);
    return NextResponse.json({ error: status === 429 ? message : "We couldn’t send your verification code. Check the email and server setup, then try again." }, { status });
  }
}
