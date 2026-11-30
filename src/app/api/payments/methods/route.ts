import { NextResponse } from "next/server";
import { getPaymentAvailability } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getPaymentAvailability());
}
