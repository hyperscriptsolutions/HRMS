import { z } from "zod";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { requireAdmin } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { computeAttendanceTimeMetrics } from "@/lib/payroll-engine";
import { recordAudit } from "@/lib/audit";
import { fail, ok } from "@/lib/errors";

const bulkSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entries: z
    .array(
      z.object({
        employeeId: z.string().min(1),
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
        reason: z.string().optional().default(""),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const body = await req.json();
    const parsed = bulkSchema.parse(body);

    await connectDB();
    const settings = await getCompanySettings();
    const month = parsed.date.slice(0, 7);

    const empIds = parsed.entries.map((e) => e.employeeId);
    const employees = await Employee.find({ _id: { $in: empIds } }).lean();
    const empMap = new Map(employees.map((e) => [String(e._id), e]));

    let createdCount = 0;
    let updatedCount = 0;

    for (const entry of parsed.entries) {
      const emp = empMap.get(entry.employeeId);
      if (!emp) continue;

      const timeMetrics =
        entry.status === "present" || entry.status === "half_day" || entry.status === "short_leave"
          ? computeAttendanceTimeMetrics(
              entry.checkIn,
              entry.checkOut,
              emp.shiftStart || settings.shiftStart,
              emp.shiftEnd || settings.shiftEnd,
              settings.lateGraceMinutes,
              settings.earlyDepartureGraceMinutes
            )
          : { workingMinutes: 0, lateMinutes: 0, earlyDepartureMinutes: 0, overtimeMinutes: 0 };

      const existing = await Attendance.findOne({ employee: entry.employeeId, date: parsed.date });
      if (existing) {
        if (
          existing.status !== entry.status ||
          existing.checkIn !== entry.checkIn ||
          existing.checkOut !== entry.checkOut
        ) {
          existing.editHistory.push({
            previousStatus: existing.status,
            newStatus: entry.status,
            previousCheckIn: existing.checkIn,
            newCheckIn: entry.checkIn,
            previousCheckOut: existing.checkOut,
            newCheckOut: entry.checkOut,
            reason: entry.reason || entry.remarks || "Bulk attendance update by Admin",
            editedBy: new mongoose.Types.ObjectId(admin.id),
            editedByName: admin.fullName,
            editedAt: new Date(),
          });
          existing.status = entry.status;
          existing.checkIn = entry.checkIn;
          existing.checkOut = entry.checkOut;
          existing.workingMinutes = timeMetrics.workingMinutes;
          existing.lateMinutes = timeMetrics.lateMinutes;
          existing.earlyDepartureMinutes = timeMetrics.earlyDepartureMinutes;
          existing.overtimeMinutes = timeMetrics.overtimeMinutes;
          existing.remarks = entry.remarks;
          await existing.save();
          updatedCount += 1;
        }
      } else {
        await Attendance.create({
          employee: entry.employeeId,
          date: parsed.date,
          month,
          status: entry.status,
          checkIn: entry.checkIn,
          checkOut: entry.checkOut,
          workingMinutes: timeMetrics.workingMinutes,
          lateMinutes: timeMetrics.lateMinutes,
          earlyDepartureMinutes: timeMetrics.earlyDepartureMinutes,
          overtimeMinutes: timeMetrics.overtimeMinutes,
          remarks: entry.remarks,
          markedBy: admin.id,
        });
        createdCount += 1;
      }
    }

    await recordAudit({
      actor: admin,
      action: "ATTENDANCE_BULK_SAVED",
      entityType: "attendance",
      summary: `Bulk attendance saved for ${parsed.date} (${createdCount} created, ${updatedCount} updated)`,
      req,
    });

    return ok({ date: parsed.date, createdCount, updatedCount });
  } catch (err) {
    return fail(err);
  }
}
