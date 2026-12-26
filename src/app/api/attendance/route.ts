import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { attendanceEntrySchema } from "@/lib/validators";
import { getCompanySettings } from "@/lib/settings";
import { computeAttendanceTimeMetrics } from "@/lib/payroll-engine";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const month = searchParams.get("month");
    const employeeId = searchParams.get("employeeId");

    const filter: Record<string, unknown> = {};

    if (user.role === "super_admin") {
      if (employeeId && employeeId !== "all") {
        assertObjectId(employeeId, "employee ID");
        filter.employee = employeeId;
      }
    } else {
      // STRICT ISOLATION: Employees can only view their own attendance
      if (!user.employeeId) return ok([]);
      if (employeeId && employeeId !== user.employeeId) {
        throw new AppError("You cannot view another employee's attendance.", 403, "FORBIDDEN");
      }
      filter.employee = user.employeeId;
    }

    if (date) filter.date = date;
    else if (month) filter.month = month;

    const records = await Attendance.find(filter)
      .populate("employee", "fullName employeeCode department designation shiftStart shiftEnd")
      .sort({ date: -1 })
      .lean();

    return ok(records);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    // STRICT RBAC: Employees cannot mark/edit attendance
    const admin = await requireAdmin(req);
    const body = await req.json();
    const parsed = attendanceEntrySchema.parse(body);
    assertObjectId(parsed.employeeId, "employee ID");

    await connectDB();
    const [employee, settings] = await Promise.all([
      Employee.findById(parsed.employeeId).lean(),
      getCompanySettings(),
    ]);
    if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

    const month = parsed.date.slice(0, 7);
    const timeMetrics =
      parsed.status === "present" || parsed.status === "half_day" || parsed.status === "short_leave"
        ? computeAttendanceTimeMetrics(
            parsed.checkIn,
            parsed.checkOut,
            employee.shiftStart || settings.shiftStart,
            employee.shiftEnd || settings.shiftEnd,
            settings.lateGraceMinutes,
            settings.earlyDepartureGraceMinutes
          )
        : { workingMinutes: 0, lateMinutes: 0, earlyDepartureMinutes: 0, overtimeMinutes: 0 };

    const existing = await Attendance.findOne({ employee: parsed.employeeId, date: parsed.date });

    if (existing) {
      // Editing existing attendance requires a mandatory reason
      const reason = (parsed.reason || parsed.remarks || "").trim();
      if (!reason) {
        throw new AppError("A reason is mandatory when editing existing attendance.", 400, "REASON_REQUIRED");
      }
      existing.editHistory.push({
        previousStatus: existing.status,
        newStatus: parsed.status,
        previousCheckIn: existing.checkIn,
        newCheckIn: parsed.checkIn,
        previousCheckOut: existing.checkOut,
        newCheckOut: parsed.checkOut,
        reason,
        editedBy: new mongoose.Types.ObjectId(admin.id),
        editedByName: admin.fullName,
        editedAt: new Date(),
      });
      existing.status = parsed.status;
      existing.checkIn = parsed.checkIn;
      existing.checkOut = parsed.checkOut;
      existing.workingMinutes = timeMetrics.workingMinutes;
      existing.lateMinutes = timeMetrics.lateMinutes;
      existing.earlyDepartureMinutes = timeMetrics.earlyDepartureMinutes;
      existing.overtimeMinutes = timeMetrics.overtimeMinutes;
      existing.remarks = parsed.remarks || existing.remarks;
      await existing.save();

      await recordAudit({
        actor: admin,
        action: "ATTENDANCE_UPDATED",
        entityType: "attendance",
        entityId: String(existing._id),
        summary: `Updated attendance for ${employee.fullName} on ${parsed.date} to ${parsed.status}`,
        reason,
        req,
      });
      return ok(existing);
    }

    const created = await Attendance.create({
      employee: parsed.employeeId,
      date: parsed.date,
      month,
      status: parsed.status,
      checkIn: parsed.checkIn,
      checkOut: parsed.checkOut,
      workingMinutes: timeMetrics.workingMinutes,
      lateMinutes: timeMetrics.lateMinutes,
      earlyDepartureMinutes: timeMetrics.earlyDepartureMinutes,
      overtimeMinutes: timeMetrics.overtimeMinutes,
      remarks: parsed.remarks,
      markedBy: admin.id,
    });

    return ok(created, 201);
  } catch (err) {
    return fail(err);
  }
}
