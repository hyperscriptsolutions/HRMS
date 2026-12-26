import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { SalarySlip } from "@/models/SalarySlip";
import { requireAuth } from "@/lib/auth";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month");
    const employeeId = searchParams.get("employeeId");

    const filter: Record<string, unknown> = {};
    if (month && month !== "all") filter.month = month;

    if (user.role === "super_admin") {
      if (employeeId && employeeId !== "all") {
        assertObjectId(employeeId, "employee ID");
        filter.employee = employeeId;
      }
    } else {
      // STRICT ISOLATION: Employees can ONLY view their own visible finalized slips
      if (!user.employeeId) return ok([]);
      if (employeeId && employeeId !== user.employeeId) {
        throw new AppError("Forbidden.", 403, "FORBIDDEN");
      }
      filter.employee = user.employeeId;
      filter.isVisibleToEmployee = true;
    }

    const slips = await SalarySlip.find(filter)
      .populate("employee", "fullName employeeCode department designation")
      .sort({ month: -1, generatedAt: -1 })
      .lean();

    return ok(slips);
  } catch (err) {
    return fail(err);
  }
}
