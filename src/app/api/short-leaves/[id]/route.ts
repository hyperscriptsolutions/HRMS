import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { ShortLeaveRequest } from "@/models/ShortLeaveRequest";
import { Attendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { requireAdmin } from "@/lib/auth";
import { shortLeaveReviewSchema } from "@/lib/validators";
import { getCompanySettings } from "@/lib/settings";
import { parseTimeToMinutes } from "@/lib/format";
import { notifyUser, recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

async function recomputeMonthCategories(employeeId: string, month: string) {
  const settings = await getCompanySettings();
  const limit = settings.shortLeavePolicy.monthlyLimit;
  const maxMinutes = Math.round((settings.shortLeavePolicy.maxHoursPerLeave || 2) * 60);

  const approved = await ShortLeaveRequest.find({
    employee: employeeId,
    month,
    status: "approved",
  }).sort({ date: 1, createdAt: 1 });

  for (let i = 0; i < approved.length; i++) {
    const item = approved[i];
    if (i < limit) {
      item.category = "within_allowance";
      item.deductionMinutes = Math.max(0, item.durationMinutes - maxMinutes);
    } else {
      item.category = "exceeding_allowance";
      item.deductionMinutes = item.durationMinutes;
    }
    await item.save();
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // STRICT RBAC: Only Super Admin can approve, reject, or modify short leaves
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "short leave ID");

    const parsed = shortLeaveReviewSchema.parse(await req.json());
    await connectDB();

    const sl = await ShortLeaveRequest.findById(id);
    if (!sl) throw new AppError("Short leave request not found.", 404, "NOT_FOUND");

    if (parsed.action === "modify") {
      if (!parsed.fromTime || !parsed.toTime) {
        throw new AppError("New fromTime and toTime are required to modify.", 400, "MISSING_FIELDS");
      }
      const fromMin = parseTimeToMinutes(parsed.fromTime);
      const toMin = parseTimeToMinutes(parsed.toTime);
      if (fromMin === null || toMin === null || toMin <= fromMin) {
        throw new AppError("Invalid modified time range.", 400, "INVALID_TIME_RANGE");
      }
      const newDuration = toMin - fromMin;
      sl.modificationHistory.push({
        previousFromTime: sl.fromTime,
        previousToTime: sl.toTime,
        previousDurationMinutes: sl.durationMinutes,
        newFromTime: parsed.fromTime,
        newToTime: parsed.toTime,
        newDurationMinutes: newDuration,
        reason: parsed.reason || parsed.reviewNote || "Adjusted by Admin",
        modifiedBy: new mongoose.Types.ObjectId(admin.id),
        modifiedByName: admin.fullName,
        modifiedAt: new Date(),
      });
      sl.fromTime = parsed.fromTime;
      sl.toTime = parsed.toTime;
      sl.durationMinutes = newDuration;
      if (parsed.reviewNote) sl.reviewNote = parsed.reviewNote;
      await sl.save();
      await recomputeMonthCategories(String(sl.employee), sl.month);

      await recordAudit({
        actor: admin,
        action: "SHORT_LEAVE_MODIFIED",
        entityType: "shortLeaveRequest",
        entityId: String(sl._id),
        summary: `Modified short leave timing on ${sl.date} to ${sl.fromTime}-${sl.toTime}`,
        reason: parsed.reason || parsed.reviewNote,
        req,
      });

      return ok(sl);
    }

    sl.status = parsed.action === "approve" ? "approved" : "rejected";
    sl.reviewedBy = new mongoose.Types.ObjectId(admin.id);
    sl.reviewedByName = admin.fullName;
    sl.reviewedAt = new Date();
    sl.reviewNote = parsed.reviewNote;
    if (sl.status === "rejected") {
      sl.category = "unapproved";
      sl.deductionMinutes = 0;
    }
    await sl.save();

    await recomputeMonthCategories(String(sl.employee), sl.month);

    if (sl.status === "approved") {
      const existingAtt = await Attendance.findOne({ employee: sl.employee, date: sl.date });
      if (!existingAtt) {
        await Attendance.create({
          employee: sl.employee,
          date: sl.date,
          month: sl.month,
          status: "short_leave",
          remarks: `Short leave (${sl.fromTime}–${sl.toTime})`,
          linkedShortLeave: sl._id,
          markedBy: admin.id,
        });
      } else if (!existingAtt.linkedShortLeave) {
        existingAtt.linkedShortLeave = sl._id;
        if (existingAtt.status === "present") {
          existingAtt.status = "short_leave";
        }
        await existingAtt.save();
      }
    }

    const updated = await ShortLeaveRequest.findById(sl._id).lean();
    const emp = await Employee.findById(sl.employee).select("fullName user").lean();
    if (emp?.user) {
      await notifyUser({
        userId: String(emp.user),
        type: "short_leave_updated",
        title: `Short Leave ${sl.status === "approved" ? "Approved" : "Rejected"}`,
        message: `Your short leave on ${sl.date} (${sl.fromTime}–${sl.toTime}) has been ${sl.status}.${parsed.reviewNote ? ` Note: ${parsed.reviewNote}` : ""}`,
        link: "/employee/leaves",
      });
    }

    await recordAudit({
      actor: admin,
      action: sl.status === "approved" ? "SHORT_LEAVE_APPROVED" : "SHORT_LEAVE_REJECTED",
      entityType: "shortLeaveRequest",
      entityId: String(sl._id),
      summary: `${sl.status.toUpperCase()} short leave for ${emp?.fullName ?? ""} on ${sl.date}`,
      reason: parsed.reviewNote,
      req,
    });

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
