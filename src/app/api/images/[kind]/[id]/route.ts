import { NextResponse } from "next/server";
import { getCategoryImage, getProductImage } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  try {
    const image = kind === "products"
      ? await getProductImage(id)
      : kind === "categories" ? await getCategoryImage(id) : null;
    if (!image || !["image/png", "image/jpeg", "image/webp"].includes(image.mimeType)) {
      return new NextResponse(null, { status: 404 });
    }

    return new Response(new Uint8Array(image.data), {
      headers: {
        "Content-Type": image.mimeType,
        "Content-Length": String(image.data.length),
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Could not load a catalogue image.", error);
    return NextResponse.json({ error: "We couldn’t load that image." }, { status: 500 });
  }
}
