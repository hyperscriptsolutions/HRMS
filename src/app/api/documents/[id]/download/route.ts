import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { EmployeeDocument } from "@/models/EmployeeDocument";
import { assertSelfOrAdmin, requireAuth } from "@/lib/auth";
import { readPrivateFile, verifySignedDownloadToken } from "@/lib/storage";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail } from "@/lib/errors";
import { safeFileName } from "@/lib/utils";

const INLINE_PREVIEWABLE_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Require valid authenticated session even with a signed token!
    const user = await requireAuth(req);
    const { id } = await context.params;
    assertObjectId(id, "document ID");

    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");
    if (!token) {
      throw new AppError("Temporary signed download token is required.", 403, "TOKEN_REQUIRED");
    }

    const payload = verifySignedDownloadToken(token);
    if (payload.docId !== id || payload.userId !== user.id) {
      throw new AppError("Download token does not match this user or document.", 403, "TOKEN_MISMATCH");
    }

    await connectDB();
    const doc = await EmployeeDocument.findOne({ _id: id, isDeleted: false }).lean();
    if (!doc) throw new AppError("Document not found.", 404, "NOT_FOUND");

    assertSelfOrAdmin(user, String(doc.employee));

    const tokenMode = payload.mode === "view" ? "view" : "download";
    if (tokenMode === "download" && user.role !== "super_admin" && !doc.allowEmployeeDownload) {
      throw new AppError("Download is restricted for this document.", 403, "DOWNLOAD_RESTRICTED");
    }

    const wantsInline = tokenMode === "view" || searchParams.get("inline") === "true";
    const isInline = wantsInline && INLINE_PREVIEWABLE_TYPES.has(doc.mimeType);
    const disposition = isInline ? "inline" : "attachment";

    // Prevent a view-only token from forcing an attachment download for restricted files
    if (!isInline && user.role !== "super_admin" && !doc.allowEmployeeDownload) {
      throw new AppError(
        "This file type cannot be previewed inline and download is restricted by HR.",
        403,
        "DOWNLOAD_RESTRICTED"
      );
    }

    const buffer = await readPrivateFile(doc.storageKey, doc.storageProvider);

    await recordAudit({
      actor: user,
      action: tokenMode === "view" ? "DOCUMENT_VIEWED" : "DOCUMENT_DOWNLOADED",
      entityType: "employeeDocument",
      entityId: String(doc._id),
      summary: `${user.fullName} ${tokenMode === "view" ? "viewed" : "downloaded"} ${doc.name}`,
      req,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `${disposition}; filename="${safeFileName(doc.originalFileName)}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return fail(err);
  }
}
