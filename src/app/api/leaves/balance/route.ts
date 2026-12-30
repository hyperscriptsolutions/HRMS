import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { LeaveRequest } from "@/models/LeaveRequest";
import { Employee } from "@/models/Employee";
import { assertSelfOrAdmin, requireAuth } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { currentMonthISO } from "@/lib/format";
import { assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const requestedEmpId = searchParams.get("employeeId");
    const month = searchParams.get("month") || currentMonthISO();

    const targetEmpId =
      user.role === "super_admin" && requestedEmpId ? requestedEmpId : user.employeeId;

    if (!targetEmpId) {
      return ok({ month, balances: [], used: {} });
    }

    assertObjectId(targetEmpId, "employee ID");
    assertSelfOrAdmin(user, targetEmpId);

    const [settings, emp] = await Promise.all([
      getCompanySettings(),
      Employee.findById(targetEmpId).select("leaveQuota").lean(),
    ]);

    const paidTotal = emp?.leaveQuota?.paid ?? settings.leavePolicy.monthlyPaidLeaves ?? 1;
    const casualTotal = emp?.leaveQuota?.casual ?? settings.leavePolicy.monthlyCasualLeaves ?? 1;
    const sickTotal = emp?.leaveQuota?.sick ?? settings.leavePolicy.monthlySickLeaves ?? 1;
    const emergencyTotal =
      emp?.leaveQuota?.emergency ?? settings.leavePolicy.monthlyEmergencyLeaves ?? 0;

    const approved = await LeaveRequest.find({
      employee: targetEmpId,
      status: "approved",
      startDate: new RegExp(`^${month}-`),
    }).lean();

    const used: Record<string, number> = {
      paid: 0,
      casual: 0,
      sick: 0,
      emergency: 0,
      unpaid: 0,
      other: 0,
    };
    for (const lv of approved) {
      used[lv.leaveType] = (used[lv.leaveType] || 0) + lv.numberOfDays;
    }

    const balances = [
      {
        type: "paid",
        label: "Paid Leave",
        total: paidTotal,
        used: used.paid,
        remaining: Math.max(0, paidTotal - used.paid),
      },
      {
        type: "casual",
        label: "Casual Leave",
        total: casualTotal,
        used: used.casual,
        remaining: Math.max(0, casualTotal - used.casual),
      },
      {
        type: "sick",
        label: "Sick Leave",
        total: sickTotal,
        used: used.sick,
        remaining: Math.max(0, sickTotal - used.sick),
      },
      {
        type: "emergency",
        label: "Emergency Leave",
        total: emergencyTotal,
        used: used.emergency,
        remaining: Math.max(0, emergencyTotal - used.emergency),
      },
      {
        type: "unpaid",
        label: "Unpaid Leave",
        total: null,
        used: used.unpaid,
        remaining: null,
      },
    ];

    return ok({ month, balances, used });
  } catch (err) {
    return fail(err);
  }
}
