import { NextResponse } from "next/server";
import { getAuthIdentity } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await getAuthIdentity();
    return NextResponse.json({ identity });
  } catch (error) {
    console.error("Could not read the current sign-in session.", error);
    return NextResponse.json({ error: "We couldn’t check your sign-in status." }, { status: 500 });
  }
}
