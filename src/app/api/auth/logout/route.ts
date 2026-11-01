import { NextResponse } from "next/server";
import { clearAuthSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  try {
    await clearAuthSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not end the sign-in session.", error);
    return NextResponse.json({ error: "We couldn’t sign you out right now." }, { status: 500 });
  }
}
