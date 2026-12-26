import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Payroll } from "@/models/Payroll";
import { requireAuth } from "@/lib/auth";
import { currentMonthISO } from "@/lib/format";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || currentMonthISO();
    const employeeId = searchParams.get("employeeId");
    const status = searchParams.get("status");

    const filter: Record<string, unknown> = {};
    if (month !== "all") filter.month = month;
    if (status && status !== "all") filter.status = status;

    if (user.role === "super_admin") {
      if (employeeId && employeeId !== "all") {
        assertObjectId(employeeId, "employee ID");
        filter.employee = employeeId;
      }
    } else {
      // STRICT ISOLATION: Employees can only view their own finalized payroll summary
      if (!user.employeeId) return ok([]);
      if (employeeId && employeeId !== user.employeeId) {
        throw new AppError("Forbidden.", 403, "FORBIDDEN");
      }
      filter.employee = user.employeeId;
      filter.status = "finalized";
    }

    const payrolls = await Payroll.find(filter)
      .populate("employee", "fullName employeeCode department designation salaryPaymentMethod")
      .sort({ month: -1, createdAt: 1 })
      .lean();

    return ok(payrolls);
  } catch (err) {
    return fail(err);
  }
}
