import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { CompanySettings } from "@/models/CompanySettings";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { recordAudit } from "@/lib/audit";
import { fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const settings = await getCompanySettings();

    if (user.role === "super_admin") {
      return ok(settings);
    }

    // Return only public policy fields to employees
    return ok({
      companyName: settings.companyName,
      legalName: settings.legalName,
      shiftStart: settings.shiftStart,
      shiftEnd: settings.shiftEnd,
      workingDays: settings.workingDays,
      weeklyOffDays: settings.weeklyOffDays,
      holidays: settings.holidays,
      shortLeavePolicy: settings.shortLeavePolicy,
      leavePolicy: settings.leavePolicy,
    });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const body = await req.json();
    await connectDB();

    const current = await getCompanySettings();
    const allowedFields = [
      "companyName",
      "legalName",
      "address",
      "email",
      "phone",
      "website",
      "gstOrCin",
      "employeeIdPrefix",
      "workingDays",
      "weeklyOffDays",
      "shiftStart",
      "shiftEnd",
      "standardWorkHoursPerDay",
      "lateGraceMinutes",
      "earlyDepartureGraceMinutes",
      "halfDayThresholdMinutes",
      "holidays",
      "shortLeavePolicy",
      "leavePolicy",
      "payrollPolicy",
    ] as const;

    const update: Record<string, unknown> = {};
    for (const f of allowedFields) {
      if (body[f] !== undefined) update[f] = body[f];
    }

    const updated = await CompanySettings.findByIdAndUpdate(current._id, update, {
      new: true,
      runValidators: true,
    });

    await recordAudit({
      actor: admin,
      action: "SETTINGS_UPDATED",
      entityType: "companySettings",
      entityId: String(current._id),
      summary: `Updated company settings (${Object.keys(update).join(", ")})`,
      after: update,
      req,
    });

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
