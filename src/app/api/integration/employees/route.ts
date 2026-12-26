import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { requireAdmin, verifyIntegrationApiKey } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";

/**
 * CRM-ready integration endpoint.
 * Accessible via valid `x-api-key` header (for Hyperscript Solutions CRM) or Super Admin session.
 * Returns ONLY non-sensitive directory identifiers — NEVER exposes salary or private documents.
 */
export async function GET(req: NextRequest) {
  try {
    const hasApiKey = verifyIntegrationApiKey(req);
    if (!hasApiKey) {
      await requireAdmin(req);
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const employeeCode = searchParams.get("employeeCode")?.trim().toUpperCase();

    const filter: Record<string, unknown> = { status: "active" };
    if (employeeCode) filter.employeeCode = employeeCode;

    const employees = await Employee.find(filter)
      .select("employeeCode fullName email mobile designation department workLocation status joiningDate")
      .sort({ employeeCode: 1 })
      .lean();

    return ok(employees);
  } catch (err) {
    return fail(err);
  }
}
