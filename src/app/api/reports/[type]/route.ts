import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { Attendance } from "@/models/Attendance";
import { LeaveRequest } from "@/models/LeaveRequest";
import { ShortLeaveRequest } from "@/models/ShortLeaveRequest";
import { Payroll } from "@/models/Payroll";
import { requireAdmin } from "@/lib/auth";
import { generateExcelReport } from "@/lib/report-exporter";
import { generateTableReportPDF } from "@/lib/pdf-generator";
import { currentMonthISO, formatMinutesAsDuration, roundMoney } from "@/lib/format";
import { AppError, fail, ok } from "@/lib/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ type: string }> }
) {
  try {
    // STRICT RBAC: Company-wide reports are Super Admin only
    await requireAdmin(req);
    await connectDB();

    const { type } = await context.params;
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || currentMonthISO();
    const format = (searchParams.get("format") || "json").toLowerCase();
    const employeeId = searchParams.get("employeeId");

    let title = "";
    let sheetName = "Report";
    let columns: Array<{ header: string; key: string; width?: number }> = [];
    let rows: Array<Record<string, unknown>> = [];

    if (type === "employees") {
      title = "Employee Directory Report";
      sheetName = "Employees";
      columns = [
        { header: "Emp ID", key: "employeeCode", width: 12 },
        { header: "Full Name", key: "fullName", width: 22 },
        { header: "Department", key: "department", width: 18 },
        { header: "Designation", key: "designation", width: 22 },
        { header: "Email", key: "email", width: 26 },
        { header: "Mobile", key: "mobile", width: 15 },
        { header: "Joining Date", key: "joiningDate", width: 14 },
        { header: "Status", key: "status", width: 12 },
        { header: "Monthly Salary (INR)", key: "monthlyFixedSalary", width: 20 },
      ];
      const emps = await Employee.find({}).sort({ employeeCode: 1 }).lean();
      rows = emps.map((e) => ({
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        department: e.department,
        designation: e.designation,
        email: e.email,
        mobile: e.mobile,
        joiningDate: e.joiningDate,
        status: e.status.toUpperCase(),
        monthlyFixedSalary: e.monthlyFixedSalary,
      }));
    } else if (type === "attendance") {
      title = `Monthly Attendance Report (${month})`;
      sheetName = "Attendance";
      columns = [
        { header: "Emp ID", key: "employeeCode", width: 12 },
        { header: "Name", key: "fullName", width: 22 },
        { header: "Department", key: "department", width: 18 },
        { header: "Present", key: "present", width: 10 },
        { header: "Half Days", key: "halfDay", width: 11 },
        { header: "Short Leave", key: "shortLeave", width: 12 },
        { header: "Approved Leave", key: "approvedLeave", width: 14 },
        { header: "Absent", key: "absent", width: 10 },
        { header: "Late Arrivals", key: "lateArrivals", width: 13 },
        { header: "Total Hours", key: "totalHours", width: 13 },
      ];
      const [emps, recs] = await Promise.all([
        Employee.find({ status: "active" }).sort({ employeeCode: 1 }).lean(),
        Attendance.find({ month }).lean(),
      ]);
      rows = emps.map((e) => {
        const list = recs.filter((r) => String(r.employee) === String(e._id));
        const present = list.filter((r) => r.status === "present").length;
        const halfDay = list.filter((r) => r.status === "half_day").length;
        const shortLeave = list.filter((r) => r.status === "short_leave").length;
        const approvedLeave = list.filter((r) => r.status === "approved_leave").length;
        const absent = list.filter((r) => r.status === "absent").length;
        const lateArrivals = list.filter((r) => r.lateMinutes > 0).length;
        const totalMinutes = list.reduce((s, r) => s + (r.workingMinutes || 0), 0);
        return {
          employeeCode: e.employeeCode,
          fullName: e.fullName,
          department: e.department,
          present,
          halfDay,
          shortLeave,
          approvedLeave,
          absent,
          lateArrivals,
          totalHours: roundMoney(totalMinutes / 60),
        };
      });
    } else if (type === "late-arrivals") {
      title = `Late Arrival Report (${month})`;
      sheetName = "Late Arrivals";
      columns = [
        { header: "Date", key: "date", width: 13 },
        { header: "Emp ID", key: "employeeCode", width: 12 },
        { header: "Employee", key: "fullName", width: 22 },
        { header: "Department", key: "department", width: 18 },
        { header: "Check-In", key: "checkIn", width: 11 },
        { header: "Late By", key: "lateBy", width: 12 },
        { header: "Remarks", key: "remarks", width: 26 },
      ];
      const recs = await Attendance.find({ month, lateMinutes: { $gt: 0 } })
        .populate("employee", "fullName employeeCode department")
        .sort({ date: -1 })
        .lean();
      rows = recs.map((r) => {
        const emp = r.employee as unknown as { employeeCode?: string; fullName?: string; department?: string };
        return {
          date: r.date,
          employeeCode: emp?.employeeCode || "",
          fullName: emp?.fullName || "",
          department: emp?.department || "",
          checkIn: r.checkIn || "—",
          lateBy: `${r.lateMinutes} mins`,
          remarks: r.remarks || "",
        };
      });
    } else if (type === "leaves") {
      title = `Leave Report (${month})`;
      sheetName = "Leaves";
      columns = [
        { header: "Emp ID", key: "employeeCode", width: 12 },
        { header: "Employee", key: "fullName", width: 22 },
        { header: "Type", key: "leaveType", width: 14 },
        { header: "Paid?", key: "isPaid", width: 9 },
        { header: "Start", key: "startDate", width: 13 },
        { header: "End", key: "endDate", width: 13 },
        { header: "Days", key: "numberOfDays", width: 8 },
        { header: "Status", key: "status", width: 12 },
        { header: "Reason", key: "reason", width: 28 },
      ];
      const list = await LeaveRequest.find({
        $or: [{ startDate: new RegExp(`^${month}-`) }, { endDate: new RegExp(`^${month}-`) }],
      })
        .populate("employee", "fullName employeeCode")
        .sort({ startDate: -1 })
        .lean();
      rows = list.map((l) => {
        const emp = l.employee as unknown as { employeeCode?: string; fullName?: string };
        return {
          employeeCode: emp?.employeeCode || "",
          fullName: emp?.fullName || "",
          leaveType: l.leaveType.toUpperCase(),
          isPaid: l.isPaid ? "Yes" : "No",
          startDate: l.startDate,
          endDate: l.endDate,
          numberOfDays: l.numberOfDays,
          status: l.status.toUpperCase(),
          reason: l.reason,
        };
      });
    } else if (type === "short-leaves") {
      title = `Short Leave Report (${month})`;
      sheetName = "Short Leaves";
      columns = [
        { header: "Date", key: "date", width: 13 },
        { header: "Emp ID", key: "employeeCode", width: 12 },
        { header: "Employee", key: "fullName", width: 22 },
        { header: "Time", key: "timeWindow", width: 15 },
        { header: "Duration", key: "duration", width: 11 },
        { header: "Category", key: "category", width: 20 },
        { header: "Status", key: "status", width: 12 },
        { header: "Reason", key: "reason", width: 24 },
      ];
      const list = await ShortLeaveRequest.find({ month })
        .populate("employee", "fullName employeeCode")
        .sort({ date: -1 })
        .lean();
      rows = list.map((s) => {
        const emp = s.employee as unknown as { employeeCode?: string; fullName?: string };
        return {
          date: s.date,
          employeeCode: emp?.employeeCode || "",
          fullName: emp?.fullName || "",
          timeWindow: `${s.fromTime}–${s.toTime}`,
          duration: formatMinutesAsDuration(s.durationMinutes),
          category: s.category.replace(/_/g, " ").toUpperCase(),
          status: s.status.toUpperCase(),
          reason: s.reason,
        };
      });
    } else if (type === "payroll" || type === "salary-expense") {
      title = type === "payroll" ? `Payroll Report (${month})` : `Salary Expense Report (${month})`;
      sheetName = "Payroll";
      columns = [
        { header: "Emp ID", key: "employeeCode", width: 12 },
        { header: "Employee", key: "fullName", width: 20 },
        { header: "Department", key: "department", width: 16 },
        { header: "Payable Days", key: "payableDays", width: 12 },
        { header: "Gross (INR)", key: "grossSalary", width: 14 },
        { header: "SL Ded. (INR)", key: "shortLeaveDeduction", width: 13 },
        { header: "Total Ded. (INR)", key: "totalDeductions", width: 15 },
        { header: "Net Salary (INR)", key: "netSalary", width: 15 },
        { header: "Status", key: "status", width: 12 },
        { header: "Payment", key: "paymentStatus", width: 12 },
      ];
      const list = await Payroll.find({ month })
        .populate("employee", "fullName employeeCode department")
        .lean();
      rows = list.map((p) => {
        const emp = p.employee as unknown as { employeeCode?: string; fullName?: string; department?: string };
        return {
          employeeCode: emp?.employeeCode || "",
          fullName: emp?.fullName || "",
          department: emp?.department || "",
          payableDays: p.metrics.payableDays,
          grossSalary: p.earnings.grossSalary,
          shortLeaveDeduction: p.deductions.shortLeaveDeduction,
          totalDeductions: p.deductions.totalDeductions,
          netSalary: p.netSalary,
          status: p.status.toUpperCase(),
          paymentStatus: p.paymentStatus.toUpperCase(),
        };
      });
    } else if (type === "salary-history") {
      title = "Employee Salary History Report";
      sheetName = "Salary History";
      columns = [
        { header: "Month", key: "month", width: 12 },
        { header: "Emp ID", key: "employeeCode", width: 12 },
        { header: "Employee", key: "fullName", width: 22 },
        { header: "Gross (INR)", key: "grossSalary", width: 15 },
        { header: "Deductions (INR)", key: "totalDeductions", width: 16 },
        { header: "Net Salary (INR)", key: "netSalary", width: 16 },
        { header: "Status", key: "status", width: 12 },
        { header: "Payment", key: "paymentStatus", width: 12 },
      ];
      const filter: Record<string, unknown> = {};
      if (employeeId && employeeId !== "all") filter.employee = employeeId;
      const list = await Payroll.find(filter)
        .populate("employee", "fullName employeeCode")
        .sort({ month: -1 })
        .lean();
      rows = list.map((p) => {
        const emp = p.employee as unknown as { employeeCode?: string; fullName?: string };
        return {
          month: p.month,
          employeeCode: emp?.employeeCode || "",
          fullName: emp?.fullName || "",
          grossSalary: p.earnings.grossSalary,
          totalDeductions: p.deductions.totalDeductions,
          netSalary: p.netSalary,
          status: p.status.toUpperCase(),
          paymentStatus: p.paymentStatus.toUpperCase(),
        };
      });
    } else {
      throw new AppError("Unknown report type.", 404, "REPORT_NOT_FOUND");
    }

    if (format === "xlsx") {
      const buf = await generateExcelReport({ sheetName, title, columns, rows });
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="hyperscript-${type}-${month}.xlsx"`,
          "Content-Length": String(buf.length),
        },
      });
    }

    if (format === "pdf") {
      const buf = await generateTableReportPDF({ title, columns, rows });
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="hyperscript-${type}-${month}.pdf"`,
          "Content-Length": String(buf.length),
        },
      });
    }

    return ok({ title, month, columns, rows });
  } catch (err) {
    return fail(err);
  }
}
