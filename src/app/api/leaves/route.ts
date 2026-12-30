import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { LeaveRequest } from "@/models/LeaveRequest";
import { Employee } from "@/models/Employee";
import { requireAuth } from "@/lib/auth";
import { leaveRequestSchema } from "@/lib/validators";
import { getCompanySettings } from "@/lib/settings";
import { countDaysInclusive } from "@/lib/format";
import { notifyAdmins, recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const employeeId = searchParams.get("employeeId");
    const month = searchParams.get("month");

    const filter: Record<string, unknown> = {};
    if (user.role === "super_admin") {
      if (employeeId && employeeId !== "all") {
        assertObjectId(employeeId, "employee ID");
        filter.employee = employeeId;
      }
    } else {
      if (!user.employeeId) return ok([]);
      if (employeeId && employeeId !== user.employeeId) {
        throw new AppError("Forbidden.", 403, "FORBIDDEN");
      }
      filter.employee = user.employeeId;
    }

    if (status && status !== "all") filter.status = status;
    if (month) {
      filter.$or = [
        { startDate: new RegExp(`^${month}-`) },
        { endDate: new RegExp(`^${month}-`) },
      ];
    }

    const leaves = await LeaveRequest.find(filter)
      .populate("employee", "fullName employeeCode department designation")
      .sort({ createdAt: -1 })
      .lean();

    return ok(leaves);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const parsed = leaveRequestSchema.parse(body);

    await connectDB();
    const settings = await getCompanySettings();

    let targetEmployeeId = user.employeeId;
    if (user.role === "super_admin" && body.employeeId) {
      assertObjectId(String(body.employeeId), "employee ID");
      targetEmployeeId = String(body.employeeId);
    }

    if (!targetEmployeeId) {
      throw new AppError("No employee profile linked to this account.", 400, "NO_EMPLOYEE_PROFILE");
    }

    const employee = await Employee.findById(targetEmployeeId).lean();
    if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

    const numberOfDays = countDaysInclusive(parsed.startDate, parsed.endDate);
    if (numberOfDays <= 0) {
      throw new AppError("End date must be on or after the start date.", 400, "INVALID_DATE_RANGE");
    }

    // Check overlap with existing pending/approved leave
    const overlap = await LeaveRequest.findOne({
      employee: targetEmployeeId,
      status: { $in: ["pending", "approved"] },
      startDate: { $lte: parsed.endDate },
      endDate: { $gte: parsed.startDate },
    }).lean();

    if (overlap) {
      throw new AppError(
        "A pending or approved leave already overlaps with these dates.",
        409,
        "LEAVE_OVERLAP"
      );
    }

    const paidTypes = new Set(
      settings.leavePolicy.paidLeaveTypes || ["paid", "casual", "sick", "emergency"]
    );
    const isPaid =
      parsed.leaveType === "paid" ||
      (parsed.leaveType !== "unpaid" && paidTypes.has(parsed.leaveType));

    const leave = await LeaveRequest.create({
      employee: targetEmployeeId,
      leaveType: parsed.leaveType,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      numberOfDays,
      reason: parsed.reason,
      status: "pending",
      isPaid,
    });

    await notifyAdmins({
      type: "leave_requested",
      title: "New Leave Request",
      message: `${employee.fullName} requested ${numberOfDays} day(s) of ${parsed.leaveType} leave (${parsed.startDate} to ${parsed.endDate}).`,
      link: "/admin/leaves",
      metadata: { leaveId: String(leave._id) },
    });

    await recordAudit({
      actor: user,
      action: "LEAVE_REQUESTED",
      entityType: "leaveRequest",
      entityId: String(leave._id),
      summary: `${employee.fullName} requested ${parsed.leaveType} leave (${parsed.startDate} to ${parsed.endDate})`,
      req,
    });

    return ok(leave, 201);
  } catch (err) {
    return fail(err);
  }
}
