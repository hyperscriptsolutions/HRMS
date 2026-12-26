import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { SalarySlip } from "@/models/SalarySlip";
import { assertSelfOrAdmin, requireAuth } from "@/lib/auth";
import { generateSalarySlipPDF } from "@/lib/pdf-generator";
import { AppError, assertObjectId, fail } from "@/lib/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;
    assertObjectId(id, "salary slip ID");

    await connectDB();
    const slip = await SalarySlip.findById(id);
    if (!slip) throw new AppError("Salary slip not found.", 404, "NOT_FOUND");

    // STRICT ISOLATION: Employees can ONLY download their own visible salary slip
    assertSelfOrAdmin(user, String(slip.employee));
    if (user.role !== "super_admin" && !slip.isVisibleToEmployee) {
      throw new AppError("This salary slip is not yet published for download.", 403, "FORBIDDEN");
    }

    const pdfBuffer = await generateSalarySlipPDF(slip);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${slip.slipNumber}.pdf"`,
        "Content-Length": String(pdfBuffer.length),
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (err) {
    return fail(err);
  }
}
