import { NextResponse } from "next/server";
import { getAuthIdentity } from "@/lib/auth";
import { readImageUpload } from "@/lib/image-upload";
import { createCategory } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!await getAuthIdentity("admin")) {
    return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Please choose a valid category name and image." }, { status: 400 });
  }

  const name = formData.get("name");
  const codAvailable = formData.get("codAvailable");
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 120) {
    return NextResponse.json({ error: "Category names must be between 2 and 120 characters." }, { status: 400 });
  }
  if (codAvailable !== "true" && codAvailable !== "false") {
    return NextResponse.json({ error: "Choose whether cash on delivery is available for this category." }, { status: 400 });
  }

  try {
    const imageUpload = await readImageUpload(formData);
    if (!imageUpload) return NextResponse.json({ error: "Choose an image for this category." }, { status: 400 });
    const category = await createCategory({ name: name.trim(), imageUpload, codAvailable: codAvailable === "true" });
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "A category with that name already exists." }, { status: 409 });
    }
    if (error instanceof Error && (error.message.startsWith("Upload") || error.message.startsWith("Choose") || error.message.startsWith("Images"))) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Could not create a product category.", error);
    return NextResponse.json({ error: "We couldn’t create that category." }, { status: 500 });
  }
}
