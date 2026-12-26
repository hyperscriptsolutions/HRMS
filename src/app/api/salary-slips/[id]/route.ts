import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { SalarySlip } from "@/models/SalarySlip";
import { requireAdmin } from "@/lib/auth";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "salary slip ID");

    const body = await req.json();
    await connectDB();

    const slip = await SalarySlip.findById(id);
    if (!slip) throw new AppError("Salary slip not found.", 404, "NOT_FOUND");

    if (typeof body.isVisibleToEmployee === "boolean") {
      slip.isVisibleToEmployee = body.isVisibleToEmployee;
    }
    await slip.save();

    return ok(slip);
  } catch (err) {
    return fail(err);
  }
}
