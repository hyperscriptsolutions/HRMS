import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Payroll } from "@/models/Payroll";
import { SalarySlip } from "@/models/SalarySlip";
import { Employee } from "@/models/Employee";
import { requireAdmin } from "@/lib/auth";
import { payrollAdjustSchema } from "@/lib/validators";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";
import { roundMoney } from "@/lib/format";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "payroll ID");

    const parsed = payrollAdjustSchema.parse(await req.json());
    await connectDB();

    const payroll = await Payroll.findById(id);
    if (!payroll) throw new AppError("Payroll record not found.", 404, "NOT_FOUND");

    const beforeNet = payroll.netSalary;

    payroll.adjustments.push({
      type: parsed.type,
      label: parsed.label,
      amount: roundMoney(parsed.amount),
      reason: parsed.reason,
      appliedBy: new mongoose.Types.ObjectId(admin.id),
      appliedByName: admin.fullName,
      appliedAt: new Date(),
    });

    if (parsed.type === "earning") {
      payroll.earnings.adjustmentAdditions = roundMoney(
        (payroll.earnings.adjustmentAdditions || 0) + parsed.amount
      );
    } else {
      payroll.deductions.adjustmentDeductions = roundMoney(
        (payroll.deductions.adjustmentDeductions || 0) + parsed.amount
      );
    }

    payroll.earnings.grossSalary = roundMoney(
      payroll.earnings.basicSalary +
        payroll.earnings.hra +
        payroll.earnings.otherAllowances +
        payroll.earnings.incentives +
        payroll.earnings.overtime +
        payroll.earnings.bonus +
        payroll.earnings.adjustmentAdditions
    );
    payroll.deductions.totalDeductions = roundMoney(
      payroll.deductions.unpaidLeaveDeduction +
        payroll.deductions.absentDeduction +
        payroll.deductions.halfDayDeduction +
        payroll.deductions.shortLeaveDeduction +
        payroll.deductions.pfDeduction +
        payroll.deductions.esiDeduction +
        payroll.deductions.otherDeductions +
        payroll.deductions.adjustmentDeductions
    );
    payroll.netSalary = roundMoney(
      Math.max(0, payroll.earnings.grossSalary - payroll.deductions.totalDeductions)
    );
    await payroll.save();

    // Update the locked salary slip snapshot with the authorized adjustment entry
    const slip = await SalarySlip.findOne({ payroll: payroll._id });
    if (slip) {
      slip.snapshot = {
        ...slip.snapshot,
        earnings: { ...payroll.earnings },
        deductions: { ...payroll.deductions },
        netSalary: payroll.netSalary,
        adjustments: payroll.adjustments.map((a) => ({
          type: a.type,
          label: a.label,
          amount: a.amount,
          reason: a.reason,
          appliedAt: a.appliedAt.toISOString(),
        })),
      };
      slip.markModified("snapshot");
      await slip.save();
    }

    const emp = await Employee.findById(payroll.employee).select("fullName employeeCode").lean();
    await recordAudit({
      actor: admin,
      action: "PAYROLL_ADJUSTMENT_APPLIED",
      entityType: "payroll",
      entityId: String(payroll._id),
      summary: `Applied authorized ${parsed.type} adjustment (${parsed.label}: ₹${parsed.amount}) for ${emp?.fullName ?? ""} (${payroll.month})`,
      before: { netSalary: beforeNet },
      after: { netSalary: payroll.netSalary, adjustment: parsed },
      reason: parsed.reason,
      req,
    });

    return ok({ payroll, salarySlip: slip });
  } catch (err) {
    return fail(err);
  }
}
