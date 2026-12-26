import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { EmployeeDocument } from "@/models/EmployeeDocument";
import { assertSelfOrAdmin, requireAuth } from "@/lib/auth";
import { createSignedDownloadToken } from "@/lib/storage";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;
    assertObjectId(id, "document ID");

    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") === "view" ? "view" : "download";

    await connectDB();
    const doc = await EmployeeDocument.findOne({ _id: id, isDeleted: false }).lean();
    if (!doc) throw new AppError("Document not found.", 404, "NOT_FOUND");

    // Enforce employee data isolation
    assertSelfOrAdmin(user, String(doc.employee));

    // Enforce per-document download permission for employees (viewing own docs is always permitted)
    if (mode === "download" && user.role !== "super_admin" && !doc.allowEmployeeDownload) {
      throw new AppError(
        "Download permission is restricted by HR for this document.",
        403,
        "DOWNLOAD_RESTRICTED"
      );
    }

    const { token, expiresAt } = createSignedDownloadToken(String(doc._id), user.id, 300, mode);
    const inlineParam = mode === "view" ? "&inline=true" : "";
    const url = `/api/documents/${doc._id}/download?token=${encodeURIComponent(token)}${inlineParam}`;

    return ok({
      url,
      expiresAt,
      ttlSeconds: 300,
      mode,
      mimeType: doc.mimeType,
      name: doc.name,
      originalFileName: doc.originalFileName,
      allowEmployeeDownload: doc.allowEmployeeDownload,
    });
  } catch (err) {
    return fail(err);
  }
}
