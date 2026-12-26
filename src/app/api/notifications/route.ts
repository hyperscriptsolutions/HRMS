import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Notification } from "@/models/Notification";
import { requireAuth } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const userObjectId = new mongoose.Types.ObjectId(user.id);
    const items = await Notification.find({
      $or: [{ recipientUser: userObjectId }, { recipientRole: user.role }],
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const mapped = items.map((n) => ({
      ...n,
      readByMe:
        n.isRead ||
        (Array.isArray(n.readBy) && n.readBy.some((id) => String(id) === user.id)),
    }));
    const unreadCount = mapped.filter((n) => !n.readByMe).length;

    return ok({ items: mapped, unreadCount });
  } catch (err) {
    return fail(err);
  }
}
