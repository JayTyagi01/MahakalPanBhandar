import { NextResponse } from "next/server";
import { isAllowedAdmin, loginAdminWithPassword } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let email: unknown;
  let password: unknown;
  try {
    const body = await request.json() as { email?: unknown; password?: unknown };
    email = body.email;
    password = body.password;
  } catch {
    return NextResponse.json({ error: "Enter your admin email and password." }, { status: 400 });
  }
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) {
    return NextResponse.json({ error: "Enter a valid admin email." }, { status: 400 });
  }
  if (typeof password !== "string" || password.length < 12 || password.length > 256) {
    return NextResponse.json({ error: "Enter your password." }, { status: 400 });
  }
  if (!isAllowedAdmin(normalizedEmail)) return NextResponse.json({ error: "Invalid admin email or password." }, { status: 401 });
  try {
    if (!await loginAdminWithPassword(normalizedEmail, password)) {
      return NextResponse.json({ error: "Invalid admin email or password, or sign-in temporarily locked." }, { status: 401 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not sign in the admin.", error);
    return NextResponse.json({ error: "We couldn’t sign in. Check the database setup and try again." }, { status: 503 });
  }
}
