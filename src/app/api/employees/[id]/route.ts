import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { User } from "@/models/User";
import { SalaryStructure } from "@/models/SalaryStructure";
import { assertSelfOrAdmin, requireAdmin, requireAuth } from "@/lib/auth";
import { updateEmployeeSchema } from "@/lib/validators";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

const TRACKED_HISTORY_FIELDS = [
  "designation",
  "department",
  "status",
  "employmentType",
  "monthlyFixedSalary",
  "basicSalary",
  "hra",
  "otherAllowances",
  "workLocation",
  "shiftStart",
  "shiftEnd",
  "salaryPaymentMethod",
] as const;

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
    const employee = await Employee.findById(id).lean();
    if (!employee) {
      throw new AppError("Employee not found.", 404, "NOT_FOUND");
    }

    const salaryStructures = await SalaryStructure.find({ employee: id })
      .sort({ effectiveFrom: -1, createdAt: -1 })
      .lean();

    // Never expose raw private storageKey in profilePhotoUrl
    return ok({
      employee: {
        ...employee,
        profilePhotoUrl: employee.profilePhotoUrl ? `/api/employees/${employee._id}/photo` : "",
      },
      salaryStructures,
    });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // STRICT RBAC: Employees can NEVER edit their official information
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "employee ID");

    const body = await req.json();
    const parsed = updateEmployeeSchema.parse(body);

    await connectDB();
    const employee = await Employee.findById(id);
    if (!employee) {
      throw new AppError("Employee not found.", 404, "NOT_FOUND");
    }

    const beforeSnapshot: Record<string, unknown> = {};
    const newEntries: Array<{
      field: string;
      previousValue: unknown;
      newValue: unknown;
      changedBy: mongoose.Types.ObjectId;
      changedByName: string;
      reason: string;
      changedAt: Date;
    }> = [];

    for (const [key, value] of Object.entries(parsed)) {
      if (key === "reason" || key === "initialPassword" || value === undefined) continue;
      const currentVal = (employee as unknown as Record<string, unknown>)[key];

      if (
        (TRACKED_HISTORY_FIELDS as readonly string[]).includes(key) &&
        String(currentVal ?? "") !== String(value ?? "")
      ) {
        beforeSnapshot[key] = currentVal;
        newEntries.push({
          field: key,
          previousValue: currentVal,
          newValue: value,
          changedBy: new mongoose.Types.ObjectId(admin.id),
          changedByName: admin.fullName,
          reason: parsed.reason || "Updated by Admin",
          changedAt: new Date(),
        });
      }

      if (key === "reportingManager") {
        employee.reportingManager = value ? new mongoose.Types.ObjectId(String(value)) : null;
        if (value) {
          const mgr = await Employee.findById(String(value)).select("fullName").lean();
          employee.reportingManagerName = mgr?.fullName ?? "";
        } else {
          employee.reportingManagerName = "";
        }
      } else {
        (employee as unknown as Record<string, unknown>)[key] = value;
      }
    }

    if (parsed.status !== undefined) {
      employee.isActive = parsed.status === "active";
      if (employee.user) {
        await User.findByIdAndUpdate(employee.user, {
          isActive: parsed.status === "active",
          ...(parsed.fullName ? { fullName: parsed.fullName } : {}),
        });
      }
    } else if (parsed.fullName && employee.user) {
      await User.findByIdAndUpdate(employee.user, { fullName: parsed.fullName });
    }

    if (newEntries.length > 0) {
      employee.changeHistory.unshift(...newEntries);
      employee.changeHistory = employee.changeHistory.slice(0, 100);
    }

    await employee.save();

    await recordAudit({
      actor: admin,
      action: "EMPLOYEE_UPDATED",
      entityType: "employee",
      entityId: String(employee._id),
      summary: `Updated employee ${employee.fullName} (${employee.employeeCode})`,
      before: beforeSnapshot,
      after: parsed,
      reason: parsed.reason,
      req,
    });

    return ok({ employee });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "employee ID");

    await connectDB();
    const employee = await Employee.findById(id);
    if (!employee) {
      throw new AppError("Employee not found.", 404, "NOT_FOUND");
    }

    // Soft deactivate to preserve payroll/attendance historical integrity
    employee.status = "inactive";
    employee.isActive = false;
    employee.changeHistory.unshift({
      field: "status",
      previousValue: "active",
      newValue: "inactive",
      changedBy: new mongoose.Types.ObjectId(admin.id),
      changedByName: admin.fullName,
      reason: "Deactivated by Admin",
      changedAt: new Date(),
    });
    await employee.save();

    if (employee.user) {
      await User.findByIdAndUpdate(employee.user, { isActive: false });
    }

    await recordAudit({
      actor: admin,
      action: "EMPLOYEE_DEACTIVATED",
      entityType: "employee",
      entityId: String(employee._id),
      summary: `Deactivated employee ${employee.fullName} (${employee.employeeCode})`,
      req,
    });

    return ok({ deactivated: true, employee });
  } catch (err) {
    return fail(err);
  }
}
