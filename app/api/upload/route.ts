import { db } from "@/lib/supabase";
import { ok, fail, errMsg } from "@/lib/http";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail("No file uploaded");
    const ext = TYPES[file.type];
    if (!ext) return fail("Use a PNG, JPG, WEBP or GIF image");
    if (file.size > 3 * 1024 * 1024) return fail("Image must be under 3 MB");
    const path = `${crypto.randomUUID()}.${ext}`;
    const sb = db();
    const { error } = await sb.storage
      .from("market-images")
      .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
    if (error) return fail(error.message, 500);
    const { data } = sb.storage.from("market-images").getPublicUrl(path);
    return ok({ url: data.publicUrl });
  } catch (e) {
    return fail(errMsg(e), 500);
  }
}
