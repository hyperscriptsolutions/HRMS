import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { LeaveRequest } from "@/models/LeaveRequest";
import { ShortLeaveRequest } from "@/models/ShortLeaveRequest";
import { SalarySlip } from "@/models/SalarySlip";
import { Payroll } from "@/models/Payroll";
import { EmployeeDocument } from "@/models/EmployeeDocument";
import { Announcement } from "@/models/Announcement";
import { requireAuth } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { currentMonthISO, dayjs, roundMoney, todayISO } from "@/lib/format";
import { fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    if (!user.employeeId) {
      return ok({ employee: null, message: "No employee profile linked to this account." });
    }

    const today = todayISO();
    const month = currentMonthISO();

    const [
      employee,
      todayAttendance,
      monthAttendance,
      pendingLeaves,
      pendingShortLeaves,
      approvedLeavesMonth,
      latestSlip,
      currentPayroll,
      documentsCount,
      announcements,
      settings,
    ] = await Promise.all([
      Employee.findById(user.employeeId).select("-changeHistory").lean(),
      Attendance.findOne({ employee: user.employeeId, date: today }).lean(),
      Attendance.find({ employee: user.employeeId, month }).lean(),
      LeaveRequest.find({ employee: user.employeeId, status: "pending" })
        .sort({ createdAt: -1 })
        .lean(),
      ShortLeaveRequest.find({ employee: user.employeeId, status: "pending" })
        .sort({ createdAt: -1 })
        .lean(),
      LeaveRequest.find({
        employee: user.employeeId,
        status: "approved",
        startDate: new RegExp(`^${month}-`),
      }).lean(),
      SalarySlip.findOne({ employee: user.employeeId, isVisibleToEmployee: true })
        .sort({ month: -1, generatedAt: -1 })
        .lean(),
      Payroll.findOne({ employee: user.employeeId, month }).select("status paymentStatus netSalary").lean(),
      EmployeeDocument.countDocuments({ employee: user.employeeId, isDeleted: false }),
      Announcement.find({ isActive: true }).sort({ publishedAt: -1 }).limit(5).lean(),
      getCompanySettings(),
    ]);

    let present = 0;
    let absent = 0;
    let halfDay = 0;
    let shortLeave = 0;
    let approvedLeave = 0;
    let lateArrivals = 0;
    let totalMinutes = 0;
    for (const r of monthAttendance) {
      if (r.status === "present") present += 1;
      else if (r.status === "absent") absent += 1;
      else if (r.status === "half_day") halfDay += 1;
      else if (r.status === "short_leave") shortLeave += 1;
      else if (r.status === "approved_leave") approvedLeave += 1;
      if (r.lateMinutes > 0) lateArrivals += 1;
      totalMinutes += r.workingMinutes || 0;
    }

    const totalMarked = present + absent + halfDay + shortLeave + approvedLeave;
    const attendancePct =
      totalMarked > 0 ? roundMoney(((present + shortLeave + halfDay * 0.5) / totalMarked) * 100) : 0;

    const usedPaid = approvedLeavesMonth
      .filter((l) => l.leaveType === "paid")
      .reduce((s, l) => s + l.numberOfDays, 0);
    const usedCasual = approvedLeavesMonth
      .filter((l) => l.leaveType === "casual")
      .reduce((s, l) => s + l.numberOfDays, 0);
    const usedSick = approvedLeavesMonth
      .filter((l) => l.leaveType === "sick")
      .reduce((s, l) => s + l.numberOfDays, 0);
    const usedEmergency = approvedLeavesMonth
      .filter((l) => l.leaveType === "emergency")
      .reduce((s, l) => s + l.numberOfDays, 0);

    const deptAnnouncements = announcements.filter(
      (a) =>
        !a.targetDepartments?.length ||
        (employee?.department && a.targetDepartments.includes(employee.department))
    );

    const paidTotal = employee?.leaveQuota?.paid ?? settings.leavePolicy.monthlyPaidLeaves ?? 1;
    const casualTotal = employee?.leaveQuota?.casual ?? settings.leavePolicy.monthlyCasualLeaves ?? 1;
    const sickTotal = employee?.leaveQuota?.sick ?? settings.leavePolicy.monthlySickLeaves ?? 1;
    const emergencyTotal =
      employee?.leaveQuota?.emergency ?? settings.leavePolicy.monthlyEmergencyLeaves ?? 0;

    return ok({
      today,
      month,
      employee: employee
        ? {
            ...employee,
            profilePhotoUrl: employee.profilePhotoUrl
              ? `/api/employees/${employee._id}/photo`
              : "",
          }
        : null,
      todayAttendance,
      monthlySummary: {
        present,
        absent,
        halfDay,
        shortLeave,
        approvedLeave,
        lateArrivals,
        totalWorkingHours: roundMoney(totalMinutes / 60),
        attendancePercentage: Math.min(100, attendancePct),
      },
      leaveBalance: {
        paid: {
          total: paidTotal,
          remaining: Math.max(0, paidTotal - usedPaid),
        },
        casual: {
          total: casualTotal,
          remaining: Math.max(0, casualTotal - usedCasual),
        },
        sick: {
          total: sickTotal,
          remaining: Math.max(0, sickTotal - usedSick),
        },
        emergency: {
          total: emergencyTotal,
          remaining: Math.max(0, emergencyTotal - usedEmergency),
        },
      },
      pendingLeaves,
      pendingShortLeaves,
      currentMonthSalaryStatus: currentPayroll
        ? {
            status: currentPayroll.status,
            paymentStatus: currentPayroll.paymentStatus,
            netSalary: currentPayroll.status === "finalized" ? currentPayroll.netSalary : null,
          }
        : { status: "not_generated", paymentStatus: "pending", netSalary: null },
      latestSlip,
      documentsCount,
      announcements: deptAnnouncements,
    });
  } catch (err) {
    return fail(err);
  }
}
