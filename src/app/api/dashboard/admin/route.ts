import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { LeaveRequest } from "@/models/LeaveRequest";
import { ShortLeaveRequest } from "@/models/ShortLeaveRequest";
import { Payroll } from "@/models/Payroll";
import { Announcement } from "@/models/Announcement";
import { requireAdmin } from "@/lib/auth";
import { currentMonthISO, dayjs, todayISO } from "@/lib/format";
import { fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    await connectDB();

    const today = todayISO();
    const month = currentMonthISO();
    const startOfMonth = dayjs().startOf("month").format("YYYY-MM-DD");

    const [
      totalEmployees,
      activeEmployees,
      todayAttendance,
      pendingLeaves,
      pendingShortLeaves,
      currentMonthPayroll,
      recentEmployees,
      recentAnnouncements,
      monthAttendance,
    ] = await Promise.all([
      Employee.countDocuments({}),
      Employee.find({ status: "active" })
        .select("fullName employeeCode department designation dateOfBirth joiningDate monthlyFixedSalary")
        .lean(),
      Attendance.find({ date: today }).lean(),
      LeaveRequest.countDocuments({ status: "pending" }),
      ShortLeaveRequest.countDocuments({ status: "pending" }),
      Payroll.find({ month }).lean(),
      Employee.find({ status: "active", joiningDate: { $gte: startOfMonth } })
        .sort({ joiningDate: -1 })
        .limit(5)
        .select("fullName employeeCode department designation joiningDate")
        .lean(),
      Announcement.find({ isActive: true }).sort({ publishedAt: -1 }).limit(4).lean(),
      Attendance.find({ month }).select("date status").lean(),
    ]);

    let presentToday = 0;
    let absentToday = 0;
    let onLeaveToday = 0;
    for (const rec of todayAttendance) {
      if (rec.status === "present" || rec.status === "short_leave" || rec.status === "half_day") {
        presentToday += 1;
      } else if (rec.status === "absent") {
        absentToday += 1;
      } else if (rec.status === "approved_leave") {
        onLeaveToday += 1;
      }
    }

    const totalPayrollExpense = currentMonthPayroll.reduce((sum, p) => sum + (p.netSalary || 0), 0);
    const finalizedPayrollCount = currentMonthPayroll.filter((p) => p.status === "finalized").length;
    const estimatedMonthlySalary = activeEmployees.reduce(
      (sum, e) => sum + (e.monthlyFixedSalary || 0),
      0
    );

    // Upcoming birthdays within next 30 days
    const now = dayjs();
    const upcomingBirthdays = activeEmployees
      .filter((e) => e.dateOfBirth)
      .map((e) => {
        const dob = dayjs(e.dateOfBirth);
        let nextBday = dob.year(now.year());
        if (nextBday.isBefore(now, "day")) nextBday = nextBday.add(1, "year");
        const daysAway = nextBday.diff(now, "day");
        return {
          _id: e._id,
          fullName: e.fullName,
          employeeCode: e.employeeCode,
          department: e.department,
          date: nextBday.format("DD MMM"),
          daysAway,
        };
      })
      .filter((b) => b.daysAway >= 0 && b.daysAway <= 30)
      .sort((a, b) => a.daysAway - b.daysAway)
      .slice(0, 5);

    // Department breakdown for chart
    const deptMap = new Map<string, number>();
    for (const emp of activeEmployees) {
      deptMap.set(emp.department, (deptMap.get(emp.department) || 0) + 1);
    }
    const departmentBreakdown = Array.from(deptMap.entries()).map(([department, count]) => ({
      department,
      count,
    }));

    // Daily attendance trend (last 10 recorded days of current month)
    const dayMap = new Map<string, { date: string; present: number; absent: number; leave: number }>();
    for (const r of monthAttendance) {
      const entry = dayMap.get(r.date) || { date: r.date.slice(5), present: 0, absent: 0, leave: 0 };
      if (r.status === "present" || r.status === "short_leave" || r.status === "half_day") entry.present += 1;
      else if (r.status === "absent") entry.absent += 1;
      else if (r.status === "approved_leave") entry.leave += 1;
      dayMap.set(r.date, entry);
    }
    const attendanceTrend = Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([, val]) => val);

    // 6-month payroll expense trend
    const recentPayrolls = await Payroll.aggregate([
      { $group: { _id: "$month", total: { $sum: "$netSalary" }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $limit: 6 },
    ]);
    const payrollTrend = recentPayrolls.map((p) => ({
      month: p._id,
      total: Math.round(p.total),
      count: p.count,
    }));

    return ok({
      today,
      month,
      kpis: {
        totalEmployees,
        activeCount: activeEmployees.length,
        presentToday,
        absentToday,
        onLeaveToday,
        pendingLeaves,
        pendingShortLeaves,
        currentMonthPayroll: totalPayrollExpense || estimatedMonthlySalary,
        isPayrollGenerated: currentMonthPayroll.length > 0,
        finalizedPayrollCount,
        totalMonthlySalaryExpense: estimatedMonthlySalary,
      },
      attendanceTrend,
      departmentBreakdown,
      payrollTrend,
      upcomingBirthdays,
      newEmployees: recentEmployees,
      recentAnnouncements,
    });
  } catch (err) {
    return fail(err);
  }
}
