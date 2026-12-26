import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { LeaveRequest } from "@/models/LeaveRequest";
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

    const settings = await getCompanySettings();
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
        total: settings.leavePolicy.annualCasualLeaves,
        used: used.casual,
        remaining: Math.max(0, settings.leavePolicy.annualCasualLeaves - used.casual),
      },
      {
        type: "sick",
        label: "Sick Leave",
        total: settings.leavePolicy.annualSickLeaves,
        used: used.sick,
        remaining: Math.max(0, settings.leavePolicy.annualSickLeaves - used.sick),
      },
      {
        type: "emergency",
        label: "Emergency Leave",
        total: settings.leavePolicy.annualEmergencyLeaves,
        used: used.emergency,
        remaining: Math.max(0, settings.leavePolicy.annualEmergencyLeaves - used.emergency),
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
