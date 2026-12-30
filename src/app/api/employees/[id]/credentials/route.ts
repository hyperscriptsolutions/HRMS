import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { User } from "@/models/User";
import { requireAdmin } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

/**
 * Super Admin only: retrieve an employee's login ID, email, and
 * encrypted-at-rest saved password. Every access is audit logged.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "employee ID");

    await connectDB();
    const employee = await Employee.findById(id)
      .select("employeeCode fullName email user")
      .lean();
    if (!employee) {
      throw new AppError("Employee not found.", 404, "NOT_FOUND");
    }

    const user = employee.user
      ? await User.findById(employee.user).select("+adminSavedPasswordEnc email username").lean()
      : await User.findOne({ employee: employee._id })
          .select("+adminSavedPasswordEnc email username")
          .lean();

    const savedPassword = decryptSecret(user?.adminSavedPasswordEnc);

    await recordAudit({
      actor: admin,
      action: "EMPLOYEE_CREDENTIALS_VIEWED",
      entityType: "employee",
      entityId: String(employee._id),
      summary: `Viewed login credentials for ${employee.fullName} (${employee.employeeCode})`,
      req,
    });

    return ok({
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      username: user?.username || employee.employeeCode.toLowerCase(),
      email: user?.email || employee.email,
      savedPassword,
      hasSavedPassword: Boolean(savedPassword),
    });
  } catch (err) {
    return fail(err);
  }
}
