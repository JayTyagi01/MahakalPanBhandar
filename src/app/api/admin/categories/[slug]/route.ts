import { NextResponse } from "next/server";
import { getAuthIdentity } from "@/lib/auth";
import { deleteCategory, updateCategory } from "@/lib/store";
import { readImageUpload } from "@/lib/image-upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ slug: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!await getAuthIdentity("admin")) {
    return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Please check the category details and try again." }, { status: 400 });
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
    const { slug } = await params;
    const category = await updateCategory(slug, {
      name: name.trim(),
      codAvailable: codAvailable === "true",
      ...(imageUpload ? { imageUpload } : {}),
    });
    return NextResponse.json({ category });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "A category with that name already exists." }, { status: 409 });
    }
    if (error instanceof Error && error.message === "Category not found.") {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && (error.message.startsWith("Upload") || error.message.startsWith("Choose") || error.message.startsWith("Images"))) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Could not update a product category.", error);
    return NextResponse.json({ error: "We couldn’t update that category." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!await getAuthIdentity("admin")) {
    return NextResponse.json({ error: "Please sign in to manage your shop." }, { status: 401 });
  }

  try {
    const { slug } = await params;
    await deleteCategory(slug);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Category not found.") {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && error.message.includes("products before deleting")) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Error && error.message === "At least one category must remain.") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error && typeof error === "object" && "code" in error
      && (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED")) {
      return NextResponse.json({ error: "Remove or reassign this category’s products before deleting it." }, { status: 409 });
    }
    console.error("Could not delete a product category.", error);
    return NextResponse.json({ error: "We couldn’t delete that category." }, { status: 500 });
  }
}
