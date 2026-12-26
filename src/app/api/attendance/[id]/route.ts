import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { requireAdmin } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { computeAttendanceTimeMetrics } from "@/lib/payroll-engine";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

const patchSchema = z.object({
  status: z.enum([
    "present",
    "absent",
    "half_day",
    "short_leave",
    "approved_leave",
    "weekly_off",
    "holiday",
  ]),
  checkIn: z.string().optional().default(""),
  checkOut: z.string().optional().default(""),
  remarks: z.string().optional().default(""),
  reason: z.string().min(3, "Mandatory edit reason is required (min 3 chars)").max(300),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "attendance ID");

    const parsed = patchSchema.parse(await req.json());
    await connectDB();

    const record = await Attendance.findById(id);
    if (!record) throw new AppError("Attendance record not found.", 404, "NOT_FOUND");

    const [employee, settings] = await Promise.all([
      Employee.findById(record.employee).lean(),
      getCompanySettings(),
    ]);

    const timeMetrics =
      parsed.status === "present" || parsed.status === "half_day" || parsed.status === "short_leave"
        ? computeAttendanceTimeMetrics(
            parsed.checkIn,
            parsed.checkOut,
            employee?.shiftStart || settings.shiftStart,
            employee?.shiftEnd || settings.shiftEnd,
            settings.lateGraceMinutes,
            settings.earlyDepartureGraceMinutes
          )
        : { workingMinutes: 0, lateMinutes: 0, earlyDepartureMinutes: 0, overtimeMinutes: 0 };

    record.editHistory.push({
      previousStatus: record.status,
      newStatus: parsed.status,
      previousCheckIn: record.checkIn,
      newCheckIn: parsed.checkIn,
      previousCheckOut: record.checkOut,
      newCheckOut: parsed.checkOut,
      reason: parsed.reason,
      editedBy: new mongoose.Types.ObjectId(admin.id),
      editedByName: admin.fullName,
      editedAt: new Date(),
    });

    record.status = parsed.status;
    record.checkIn = parsed.checkIn;
    record.checkOut = parsed.checkOut;
    record.workingMinutes = timeMetrics.workingMinutes;
    record.lateMinutes = timeMetrics.lateMinutes;
    record.earlyDepartureMinutes = timeMetrics.earlyDepartureMinutes;
    record.overtimeMinutes = timeMetrics.overtimeMinutes;
    record.remarks = parsed.remarks;
    await record.save();

    await recordAudit({
      actor: admin,
      action: "ATTENDANCE_EDITED",
      entityType: "attendance",
      entityId: String(record._id),
      summary: `Edited attendance for ${employee?.fullName ?? ""} on ${record.date}`,
      reason: parsed.reason,
      after: { status: parsed.status, checkIn: parsed.checkIn, checkOut: parsed.checkOut },
      req,
    });

    return ok(record);
  } catch (err) {
    return fail(err);
  }
}
