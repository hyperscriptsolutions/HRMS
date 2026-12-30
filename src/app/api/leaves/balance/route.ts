import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { LeaveRequest } from "@/models/LeaveRequest";
import { Employee } from "@/models/Employee";
import { assertSelfOrAdmin, requireAuth } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { dayjs } from "@/lib/format";
import { assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const requestedEmpId = searchParams.get("employeeId");
    const year = searchParams.get("year") || String(dayjs().year());

    const targetEmpId =
      user.role === "super_admin" && requestedEmpId ? requestedEmpId : user.employeeId;

    if (!targetEmpId) {
      return ok({ year, balances: [], used: {} });
    }

    assertObjectId(targetEmpId, "employee ID");
    assertSelfOrAdmin(user, targetEmpId);

    const [settings, emp] = await Promise.all([
      getCompanySettings(),
      Employee.findById(targetEmpId).select("leaveQuota").lean(),
    ]);
    const casualTotal = emp?.leaveQuota?.casual ?? settings.leavePolicy.annualCasualLeaves;
    const sickTotal = emp?.leaveQuota?.sick ?? settings.leavePolicy.annualSickLeaves;
    const emergencyTotal = emp?.leaveQuota?.emergency ?? settings.leavePolicy.annualEmergencyLeaves;

    const approved = await LeaveRequest.find({
      employee: targetEmpId,
      status: "approved",
      startDate: new RegExp(`^${year}-`),
    }).lean();

    const used: Record<string, number> = { casual: 0, sick: 0, emergency: 0, unpaid: 0, other: 0 };
    for (const lv of approved) {
      used[lv.leaveType] = (used[lv.leaveType] || 0) + lv.numberOfDays;
    }

    const balances = [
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

    return ok({ year, balances, used });
  } catch (err) {
    return fail(err);
  }
}
