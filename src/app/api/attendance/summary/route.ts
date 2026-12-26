import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { requireAuth } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { currentMonthISO, getMonthDates, getWeekdayName, roundMoney } from "@/lib/format";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || currentMonthISO();
    const requestedEmpId = searchParams.get("employeeId");

    let targetEmpId: string | null = null;
    if (user.role === "super_admin") {
      if (requestedEmpId && requestedEmpId !== "all") {
        assertObjectId(requestedEmpId, "employee ID");
        targetEmpId = requestedEmpId;
      }
    } else {
      if (!user.employeeId) return ok([]);
      if (requestedEmpId && requestedEmpId !== user.employeeId) {
        throw new AppError("Forbidden.", 403, "FORBIDDEN");
      }
      targetEmpId = user.employeeId;
    }

    const settings = await getCompanySettings();
    const dates = getMonthDates(month);
    const holidaySet = new Set(
      settings.holidays.filter((h) => h.date.startsWith(`${month}-`)).map((h) => h.date)
    );
    const weeklyOffSet = new Set(settings.weeklyOffDays.map((d) => d.toLowerCase()));

    let scheduledWorkingDays = 0;
    for (const d of dates) {
      if (!weeklyOffSet.has(getWeekdayName(d).toLowerCase()) && !holidaySet.has(d)) {
        scheduledWorkingDays += 1;
      }
    }

    const empFilter: Record<string, unknown> = targetEmpId ? { _id: targetEmpId } : { status: "active" };
    const employees = await Employee.find(empFilter)
      .select("fullName employeeCode department designation")
      .sort({ employeeCode: 1 })
      .lean();

    const attFilter: Record<string, unknown> = { month };
    if (targetEmpId) attFilter.employee = targetEmpId;
    const records = await Attendance.find(attFilter).lean();

    const byEmp = new Map<string, typeof records>();
    for (const r of records) {
      const key = String(r.employee);
      const list = byEmp.get(key) ?? [];
      list.push(r);
      byEmp.set(key, list);
    }

    const summaries = employees.map((emp) => {
      const list = byEmp.get(String(emp._id)) ?? [];
      let present = 0;
      let absent = 0;
      let halfDay = 0;
      let shortLeave = 0;
      let approvedLeave = 0;
      let weeklyOff = 0;
      let holiday = 0;
      let lateArrivals = 0;
      let earlyDepartures = 0;
      let totalWorkingMinutes = 0;

      for (const r of list) {
        if (r.status === "present") present += 1;
        else if (r.status === "absent") absent += 1;
        else if (r.status === "half_day") halfDay += 1;
        else if (r.status === "short_leave") shortLeave += 1;
        else if (r.status === "approved_leave") approvedLeave += 1;
        else if (r.status === "weekly_off") weeklyOff += 1;
        else if (r.status === "holiday") holiday += 1;
        if (r.lateMinutes > 0) lateArrivals += 1;
        if (r.earlyDepartureMinutes > 0) earlyDepartures += 1;
        totalWorkingMinutes += r.workingMinutes || 0;
      }

      const effectivePresent = present + shortLeave + halfDay * 0.5;
      const markedWorkDays = present + shortLeave + halfDay + absent + approvedLeave;
      const denom = markedWorkDays > 0 ? markedWorkDays : scheduledWorkingDays;
      const attendancePercentage = denom > 0 ? roundMoney((effectivePresent / denom) * 100) : 0;

      return {
        employee: emp,
        month,
        scheduledWorkingDays,
        present,
        absent,
        halfDay,
        shortLeave,
        approvedLeave,
        weeklyOff,
        holiday,
        lateArrivals,
        earlyDepartures,
        totalWorkingHours: roundMoney(totalWorkingMinutes / 60),
        attendancePercentage: Math.min(100, attendancePercentage),
      };
    });

    return ok(summaries);
  } catch (err) {
    return fail(err);
  }
}
