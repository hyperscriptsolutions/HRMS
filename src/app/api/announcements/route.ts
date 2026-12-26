import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Announcement } from "@/models/Announcement";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { announcementSchema } from "@/lib/validators";
import { recordAudit } from "@/lib/audit";
import { Notification } from "@/models/Notification";
import { fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const filter: Record<string, unknown> = {};
    if (user.role !== "super_admin") {
      filter.isActive = true;
      if (user.department) {
        filter.$or = [
          { targetDepartments: { $size: 0 } },
          { targetDepartments: user.department },
        ];
      }
    }

    const items = await Announcement.find(filter).sort({ publishedAt: -1 }).lean();
    return ok(items);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const parsed = announcementSchema.parse(await req.json());

    await connectDB();
    const item = await Announcement.create({
      title: parsed.title,
      body: parsed.body,
      category: parsed.category,
      priority: parsed.priority,
      targetDepartments: parsed.targetDepartments ?? [],
      expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : null,
      isActive: parsed.isActive ?? true,
      publishedBy: admin.id,
      publishedByName: admin.fullName,
      publishedAt: new Date(),
    });

    if (item.isActive) {
      await Notification.create({
        recipientUser: null,
        recipientRole: "employee",
        type: "announcement_published",
        title: `Announcement: ${item.title}`,
        message: item.body.slice(0, 140),
        link: "/employee/announcements",
        metadata: { announcementId: String(item._id) },
      });
    }

    await recordAudit({
      actor: admin,
      action: "ANNOUNCEMENT_PUBLISHED",
      entityType: "announcement",
      entityId: String(item._id),
      summary: `Published announcement "${item.title}"`,
      req,
    });

    return ok(item, 201);
  } catch (err) {
    return fail(err);
  }
}
