import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Payroll } from "@/models/Payroll";
import { SalarySlip } from "@/models/SalarySlip";
import { Employee } from "@/models/Employee";
import { requireAdmin } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { notifyUser, recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "payroll ID");

    await connectDB();
    const payroll = await Payroll.findById(id);
    if (!payroll) throw new AppError("Payroll record not found.", 404, "NOT_FOUND");
    if (payroll.status === "finalized") {
      throw new AppError("Payroll is already finalized and locked.", 409, "ALREADY_FINALIZED");
    }

    const [employee, settings] = await Promise.all([
      Employee.findById(payroll.employee).lean(),
      getCompanySettings(),
    ]);
    if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

    payroll.status = "finalized";
    payroll.lockedAt = new Date();
    payroll.lockedBy = new mongoose.Types.ObjectId(admin.id);
    payroll.lockedByName = admin.fullName;
    if (payroll.paymentStatus === "pending") payroll.paymentStatus = "processed";
    await payroll.save();

    const slipNumber = `HS-${payroll.month.replace("-", "")}-${employee.employeeCode}`;

    const snapshot = {
      company: {
        name: settings.legalName || settings.companyName,
        address: settings.address,
        email: settings.email,
        phone: settings.phone,
        website: settings.website,
        gstOrCin: settings.gstOrCin,
      },
      employee: {
        employeeCode: employee.employeeCode,
        fullName: employee.fullName,
        designation: employee.designation,
        department: employee.department,
        joiningDate: employee.joiningDate,
        paymentMethod: employee.salaryPaymentMethod,
        bankAccountNumber: employee.bankAccountNumber
          ? `XXXX${employee.bankAccountNumber.slice(-4)}`
          : "",
        panNumber: employee.panNumber || "",
      },
      metrics: { ...payroll.metrics },
      earnings: { ...payroll.earnings },
      deductions: { ...payroll.deductions },
      netSalary: payroll.netSalary,
      paymentStatus: payroll.paymentStatus,
      adjustments: payroll.adjustments.map((a) => ({
        type: a.type,
        label: a.label,
        amount: a.amount,
        reason: a.reason,
        appliedAt: a.appliedAt.toISOString(),
      })),
    };

    const existingSlip = await SalarySlip.findOne({ payroll: payroll._id });
    const slip = existingSlip
      ? await SalarySlip.findByIdAndUpdate(
          existingSlip._id,
          { snapshot, generatedBy: admin.id, generatedByName: admin.fullName, generatedAt: new Date() },
          { new: true }
        )
      : await SalarySlip.create({
          payroll: payroll._id,
          employee: employee._id,
          month: payroll.month,
          slipNumber,
          snapshot,
          generatedBy: admin.id,
          generatedByName: admin.fullName,
          generatedAt: new Date(),
          isVisibleToEmployee: true,
        });

    if (employee.user) {
      await notifyUser({
        userId: String(employee.user),
        type: "salary_slip_generated",
        title: `Salary Slip Generated (${payroll.month})`,
        message: `Your finalized salary slip (${slipNumber}) is now available to view and download.`,
        link: "/employee/salary",
      });
    }

    await recordAudit({
      actor: admin,
      action: "PAYROLL_FINALIZED",
      entityType: "payroll",
      entityId: String(payroll._id),
      summary: `Finalized & locked payroll for ${employee.fullName} (${payroll.month}) — Net ₹${payroll.netSalary}`,
      req,
    });

    return ok({ payroll, salarySlip: slip });
  } catch (err) {
    return fail(err);
  }
}
