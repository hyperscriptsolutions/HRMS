import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { ShortLeaveRequest } from "@/models/ShortLeaveRequest";
import { Employee } from "@/models/Employee";
import { requireAuth } from "@/lib/auth";
import { shortLeaveRequestSchema } from "@/lib/validators";
import { getCompanySettings } from "@/lib/settings";
import { parseTimeToMinutes } from "@/lib/format";
import { notifyAdmins, recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month");
    const status = searchParams.get("status");
    const employeeId = searchParams.get("employeeId");

    const filter: Record<string, unknown> = {};
    if (user.role === "super_admin") {
      if (employeeId && employeeId !== "all") {
        assertObjectId(employeeId, "employee ID");
        filter.employee = employeeId;
      }
    } else {
      if (!user.employeeId) return ok({ requests: [], policy: null });
      if (employeeId && employeeId !== user.employeeId) {
        throw new AppError("Forbidden.", 403, "FORBIDDEN");
      }
      filter.employee = user.employeeId;
    }

    if (month) filter.month = month;
    if (status && status !== "all") filter.status = status;

    const [requests, settings] = await Promise.all([
      ShortLeaveRequest.find(filter)
        .populate("employee", "fullName employeeCode department designation")
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      getCompanySettings(),
    ]);

    return ok({
      requests,
      policy: settings.shortLeavePolicy,
    });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const parsed = shortLeaveRequestSchema.parse(body);

    const fromMin = parseTimeToMinutes(parsed.fromTime);
    const toMin = parseTimeToMinutes(parsed.toTime);
    if (fromMin === null || toMin === null || toMin <= fromMin) {
      throw new AppError("End time must be after start time.", 400, "INVALID_TIME_RANGE");
    }
    const durationMinutes = toMin - fromMin;

    await connectDB();
    let targetEmployeeId = user.employeeId;
    if (user.role === "super_admin" && body.employeeId) {
      assertObjectId(String(body.employeeId), "employee ID");
      targetEmployeeId = String(body.employeeId);
    }
    if (!targetEmployeeId) {
      throw new AppError("No employee profile linked to this account.", 400, "NO_EMPLOYEE_PROFILE");
    }

    const [employee, settings] = await Promise.all([
      Employee.findById(targetEmployeeId).lean(),
      getCompanySettings(),
    ]);
    if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

    const month = parsed.date.slice(0, 7);
    const approvedCount = await ShortLeaveRequest.countDocuments({
      employee: targetEmployeeId,
      month,
      status: "approved",
    });

    const maxMinutes = Math.round((settings.shortLeavePolicy.maxHoursPerLeave || 2) * 60);
    const exceedsCount = approvedCount >= settings.shortLeavePolicy.monthlyLimit;
    const predictedCategory = exceedsCount ? "exceeding_allowance" : "within_allowance";
    const predictedDeductionMinutes = exceedsCount
      ? durationMinutes
      : Math.max(0, durationMinutes - maxMinutes);

    const sl = await ShortLeaveRequest.create({
      employee: targetEmployeeId,
      date: parsed.date,
      month,
      fromTime: parsed.fromTime,
      toTime: parsed.toTime,
      durationMinutes,
      reason: parsed.reason,
      status: "pending",
      category: predictedCategory,
      deductionMinutes: predictedDeductionMinutes,
    });

    await notifyAdmins({
      type: "short_leave_requested",
      title: "New Short Leave Request",
      message: `${employee.fullName} requested a ${Math.round((durationMinutes / 60) * 10) / 10}h short leave on ${parsed.date} (${parsed.fromTime}–${parsed.toTime}).`,
      link: "/admin/short-leaves",
      metadata: { shortLeaveId: String(sl._id) },
    });

    await recordAudit({
      actor: user,
      action: "SHORT_LEAVE_REQUESTED",
      entityType: "shortLeaveRequest",
      entityId: String(sl._id),
      summary: `${employee.fullName} requested short leave on ${parsed.date} (${parsed.fromTime}-${parsed.toTime})`,
      req,
    });

    return ok(sl, 201);
  } catch (err) {
    return fail(err);
  }
}
