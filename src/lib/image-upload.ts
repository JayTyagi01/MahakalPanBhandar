export type ImageUpload = {
  data: Buffer;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
};

const maximumImageSize = 5 * 1024 * 1024;

export async function readImageUpload(formData: FormData, fieldName = "imageFile"): Promise<ImageUpload | null> {
  const file = formData.get(fieldName);
  if (file === null) return null;
  if (!(file instanceof File)) throw new Error("Choose a valid image file.");
  if (file.size === 0) return null;
  if (file.size > maximumImageSize) throw new Error("Images must be 5 MB or smaller.");

  const data = Buffer.from(await file.arrayBuffer());
  const mimeType = data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ? "image/png"
    : data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
      ? "image/jpeg"
      : data.subarray(0, 4).toString("ascii") === "RIFF" && data.subarray(8, 12).toString("ascii") === "WEBP"
        ? "image/webp"
        : null;

  if (!mimeType || file.type !== mimeType) {
    throw new Error("Upload a valid PNG, JPEG, or WebP image.");
  }

  return { data, mimeType };
}
