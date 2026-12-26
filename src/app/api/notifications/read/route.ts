import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Notification } from "@/models/Notification";
import { requireAuth } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const body = await req.json().catch(() => ({}));
    const userObjectId = new mongoose.Types.ObjectId(user.id);

    if (body.notificationId && mongoose.Types.ObjectId.isValid(body.notificationId)) {
      await Notification.findByIdAndUpdate(body.notificationId, {
        $addToSet: { readBy: userObjectId },
        ...(user.role === "super_admin" ? {} : {}),
      });
    } else {
      await Notification.updateMany(
        {
          $or: [{ recipientUser: userObjectId }, { recipientRole: user.role }],
        },
        {
          $addToSet: { readBy: userObjectId },
        }
      );
    }

    return ok({ markedRead: true });
  } catch (err) {
    return fail(err);
  }
}
