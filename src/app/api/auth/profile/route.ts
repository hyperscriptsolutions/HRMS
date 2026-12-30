import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { requireAdmin } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { AppError, fail, ok } from "@/lib/errors";

const updateAdminProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
});

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const parsed = updateAdminProfileSchema.parse(await req.json());

    await connectDB();
    const user = await User.findById(admin.id);
    if (!user) throw new AppError("Account not found.", 404, "NOT_FOUND");

    const previousName = user.fullName;
    user.fullName = parsed.fullName;
    await user.save();

    await recordAudit({
      actor: admin,
      action: "ADMIN_PROFILE_UPDATED",
      entityType: "user",
      entityId: String(user._id),
      summary: `Updated admin display name from "${previousName}" to "${user.fullName}"`,
      before: { fullName: previousName },
      after: { fullName: user.fullName },
      req,
    });

    return ok({
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    return fail(err);
  }
}
