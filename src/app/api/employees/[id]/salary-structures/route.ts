import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { SalaryStructure } from "@/models/SalaryStructure";
import { assertSelfOrAdmin, requireAdmin, requireAuth } from "@/lib/auth";
import { salaryStructureSchema } from "@/lib/validators";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";
import { roundMoney } from "@/lib/format";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;
    assertObjectId(id, "employee ID");
    assertSelfOrAdmin(user, id);

    await connectDB();
    const structures = await SalaryStructure.find({ employee: id })
      .sort({ effectiveFrom: -1, createdAt: -1 })
      .lean();
    return ok(structures);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // STRICT RBAC: Only Admin can update salary structures
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "employee ID");

    const body = await req.json();
    const parsed = salaryStructureSchema.parse(body);

    await connectDB();
    const employee = await Employee.findById(id);
    if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

    // Deactivate prior active structures only for history clarity while keeping effectiveFrom dates
    await SalaryStructure.updateMany({ employee: id, isActive: true }, { isActive: false });

    const created = await SalaryStructure.create({
      employee: id,
      effectiveFrom: parsed.effectiveFrom,
      monthlyFixedSalary: roundMoney(parsed.monthlyFixedSalary),
      basicSalary: roundMoney(parsed.basicSalary),
      hra: roundMoney(parsed.hra),
      otherAllowances: roundMoney(parsed.otherAllowances),
      defaultIncentives: roundMoney(parsed.defaultIncentives),
      overtimeRatePerHour: roundMoney(parsed.overtimeRatePerHour),
      pfApplicable: parsed.pfApplicable,
      pfEmployeeRate: parsed.pfEmployeeRate,
      esiApplicable: parsed.esiApplicable,
      esiEmployeeRate: parsed.esiEmployeeRate,
      paymentMethod: parsed.paymentMethod,
      notes: parsed.notes,
      isActive: true,
      createdBy: admin.id,
    });

    const prevSalary = employee.monthlyFixedSalary;
    employee.monthlyFixedSalary = created.monthlyFixedSalary;
    employee.basicSalary = created.basicSalary;
    employee.hra = created.hra;
    employee.otherAllowances = created.otherAllowances;
    employee.incentives = created.defaultIncentives;
    employee.overtimeRate = created.overtimeRatePerHour;
    employee.pfApplicable = created.pfApplicable;
    employee.esiApplicable = created.esiApplicable;
    employee.salaryEffectiveDate = created.effectiveFrom;
    employee.salaryPaymentMethod = created.paymentMethod;
    employee.changeHistory.unshift({
      field: "monthlyFixedSalary",
      previousValue: prevSalary,
      newValue: created.monthlyFixedSalary,
      changedBy: new mongoose.Types.ObjectId(admin.id),
      changedByName: admin.fullName,
      reason: parsed.notes || `New salary structure effective ${parsed.effectiveFrom}`,
      changedAt: new Date(),
    });
    await employee.save();

    await recordAudit({
      actor: admin,
      action: "SALARY_STRUCTURE_CREATED",
      entityType: "salaryStructure",
      entityId: String(created._id),
      summary: `Revised salary for ${employee.fullName} (${employee.employeeCode}) from ₹${prevSalary} to ₹${created.monthlyFixedSalary} effective ${created.effectiveFrom}`,
      before: { monthlyFixedSalary: prevSalary },
      after: { monthlyFixedSalary: created.monthlyFixedSalary, effectiveFrom: created.effectiveFrom },
      reason: parsed.notes,
      req,
    });

    return ok(created, 201);
  } catch (err) {
    return fail(err);
  }
}
