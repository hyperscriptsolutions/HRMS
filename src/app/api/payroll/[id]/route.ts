import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Payroll } from "@/models/Payroll";
import { SalarySlip } from "@/models/SalarySlip";
import { requireAdmin } from "@/lib/auth";
import { payrollUpdateDraftSchema } from "@/lib/validators";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";
import { roundMoney } from "@/lib/format";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "payroll ID");

    const parsed = payrollUpdateDraftSchema.parse(await req.json());
    await connectDB();

    const payroll = await Payroll.findById(id);
    if (!payroll) throw new AppError("Payroll record not found.", 404, "NOT_FOUND");

    // Once finalized, only paymentStatus & remarks can be updated; amounts require /adjust!
    if (payroll.status === "finalized") {
      if (
        parsed.incentives !== undefined ||
        parsed.bonus !== undefined ||
        parsed.overtimeHours !== undefined ||
        parsed.otherDeductions !== undefined
      ) {
        throw new AppError(
          "Finalized payroll is locked. Use Authorized Adjustment to modify amounts with an audit trail.",
          409,
          "PAYROLL_LOCKED"
        );
      }
      if (parsed.paymentStatus) {
        payroll.paymentStatus = parsed.paymentStatus;
        if (parsed.paymentStatus === "paid") payroll.paidAt = new Date();
        // Keep slip snapshot payment status synced
        await SalarySlip.findOneAndUpdate(
          { payroll: payroll._id },
          { "snapshot.paymentStatus": parsed.paymentStatus }
        );
      }
      if (parsed.remarks !== undefined) payroll.remarks = parsed.remarks;
      await payroll.save();

      await recordAudit({
        actor: admin,
        action: "PAYROLL_PAYMENT_UPDATED",
        entityType: "payroll",
        entityId: String(payroll._id),
        summary: `Updated payment status for ${payroll.month} to ${payroll.paymentStatus}`,
        req,
      });
      return ok(payroll);
    }

    // Draft / reviewed updates
    if (parsed.incentives !== undefined) payroll.earnings.incentives = roundMoney(parsed.incentives);
    if (parsed.bonus !== undefined) payroll.earnings.bonus = roundMoney(parsed.bonus);
    if (parsed.overtimeHours !== undefined) {
      payroll.metrics.overtimeHours = roundMoney(parsed.overtimeHours);
      payroll.earnings.overtime = roundMoney(
        parsed.overtimeHours * (payroll.calculationRulesSnapshot.overtimeRatePerHour || 0)
      );
    }
    if (parsed.otherDeductions !== undefined) {
      payroll.deductions.otherDeductions = roundMoney(parsed.otherDeductions);
    }
    if (parsed.remarks !== undefined) payroll.remarks = parsed.remarks;
    if (parsed.status) payroll.status = parsed.status;
    if (parsed.paymentStatus) {
      payroll.paymentStatus = parsed.paymentStatus;
      if (parsed.paymentStatus === "paid") payroll.paidAt = new Date();
    }

    // Recompute totals cleanly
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

    await recordAudit({
      actor: admin,
      action: "PAYROLL_DRAFT_UPDATED",
      entityType: "payroll",
      entityId: String(payroll._id),
      summary: `Updated draft payroll (${payroll.month})`,
      after: parsed,
      req,
    });

    return ok(payroll);
  } catch (err) {
    return fail(err);
  }
}
