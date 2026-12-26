import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Announcement } from "@/models/Announcement";
import { requireAdmin } from "@/lib/auth";
import { announcementSchema } from "@/lib/validators";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "announcement ID");

    const parsed = announcementSchema.partial().parse(await req.json());
    await connectDB();

    const item = await Announcement.findByIdAndUpdate(
      id,
      {
        ...parsed,
        ...(parsed.expiresAt !== undefined
          ? { expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : null }
          : {}),
      },
      { new: true }
    );
    if (!item) throw new AppError("Announcement not found.", 404, "NOT_FOUND");
    return ok(item);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "announcement ID");

    await connectDB();
    const deleted = await Announcement.findByIdAndDelete(id);
    if (!deleted) throw new AppError("Announcement not found.", 404, "NOT_FOUND");
    return ok({ deleted: true });
  } catch (err) {
    return fail(err);
  }
}
