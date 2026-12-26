import { z } from "zod";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { SalaryStructure } from "@/models/SalaryStructure";
import { Attendance } from "@/models/Attendance";
import { LeaveRequest } from "@/models/LeaveRequest";
import { ShortLeaveRequest } from "@/models/ShortLeaveRequest";
import { Payroll } from "@/models/Payroll";
import { requireAdmin } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { calculateMonthlyPayroll } from "@/lib/payroll-engine";
import { notifyAdmins, recordAudit } from "@/lib/audit";
import { dayjs } from "@/lib/format";
import { fail, ok } from "@/lib/errors";

const generateSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM format"),
  employeeId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const parsed = generateSchema.parse(await req.json());
    const { month } = parsed;

    await connectDB();
    const settings = await getCompanySettings();
    const monthStart = `${month}-01`;
    const monthEnd = dayjs(monthStart).endOf("month").format("YYYY-MM-DD");

    const empFilter: Record<string, unknown> = { status: "active" };
    if (parsed.employeeId) empFilter._id = parsed.employeeId;

    const employees = await Employee.find(empFilter).lean();
    const results = [];
    let skippedFinalized = 0;

    for (const emp of employees) {
      const existing = await Payroll.findOne({ month, employee: emp._id });
      // NEVER overwrite finalized payroll snapshots!
      if (existing && existing.status === "finalized") {
        skippedFinalized += 1;
        results.push(existing);
        continue;
      }

      // Fetch applicable salary structure effective on or before month end
      const structure = await SalaryStructure.findOne({
        employee: emp._id,
        effectiveFrom: { $lte: monthEnd },
      })
        .sort({ effectiveFrom: -1, createdAt: -1 })
        .lean();

      const [attendanceRecords, approvedLeaves, shortLeaves] = await Promise.all([
        Attendance.find({ employee: emp._id, month }).lean(),
        LeaveRequest.find({
          employee: emp._id,
          status: "approved",
          startDate: { $lte: monthEnd },
          endDate: { $gte: monthStart },
        }).lean(),
        ShortLeaveRequest.find({ employee: emp._id, month })
          .sort({ date: 1, createdAt: 1 })
          .lean(),
      ]);

      // Preserve admin draft overrides if regenerating a draft
      const overrides = existing
        ? {
            incentives: existing.earnings.incentives,
            bonus: existing.earnings.bonus,
            otherDeductions: existing.deductions.otherDeductions,
          }
        : undefined;

      const calc = calculateMonthlyPayroll({
        month,
        employee: emp,
        salaryStructure: structure,
        settings,
        attendanceRecords,
        approvedLeaves,
        shortLeaves,
        overrides,
      });

      if (existing) {
        existing.salaryStructure = structure?._id ?? null;
        existing.calculationRulesSnapshot = calc.calculationRulesSnapshot;
        existing.metrics = calc.metrics;
        existing.earnings = calc.earnings;
        existing.deductions = calc.deductions;
        existing.netSalary = calc.netSalary;
        existing.generatedBy = admin.id as unknown as typeof existing.generatedBy;
        await existing.save();
        results.push(existing);
      } else {
        const created = await Payroll.create({
          month,
          employee: emp._id,
          salaryStructure: structure?._id ?? null,
          status: "draft",
          paymentStatus: "pending",
          calculationRulesSnapshot: calc.calculationRulesSnapshot,
          metrics: calc.metrics,
          earnings: calc.earnings,
          deductions: calc.deductions,
          netSalary: calc.netSalary,
          generatedBy: admin.id,
        });
        results.push(created);
      }
    }

    await notifyAdmins({
      type: "payroll_ready",
      title: `Payroll Ready for Review (${month})`,
      message: `Draft payroll calculated for ${results.length - skippedFinalized} employee(s). Review and finalize when ready.`,
      link: `/admin/payroll?month=${month}`,
    });

    await recordAudit({
      actor: admin,
      action: "PAYROLL_GENERATED",
      entityType: "payroll",
      summary: `Generated draft payroll for ${month} (${results.length} records, ${skippedFinalized} locked skipped)`,
      req,
    });

    return ok({ month, count: results.length, skippedFinalized, records: results });
  } catch (err) {
    return fail(err);
  }
}
