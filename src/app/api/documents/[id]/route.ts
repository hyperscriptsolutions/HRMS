import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { EmployeeDocument } from "@/models/EmployeeDocument";
import { Employee } from "@/models/Employee";
import { requireAdmin } from "@/lib/auth";
import { deletePrivateFile, savePrivateFile, validateUploadFile } from "@/lib/storage";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // STRICT RBAC: Only Admin can modify/replace official documents
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "document ID");

    await connectDB();
    const doc = await EmployeeDocument.findOne({ _id: id, isDeleted: false });
    if (!doc) throw new AppError("Document not found.", 404, "NOT_FOUND");

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      if (!file) throw new AppError("Replacement file is required.", 400, "MISSING_FILE");
      validateUploadFile(file);

      const employee = await Employee.findById(doc.employee).select("employeeCode fullName").lean();
      if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

      const buffer = Buffer.from(await file.arrayBuffer());
      const saved = await savePrivateFile(buffer, employee.employeeCode, file.name, file.type);

      doc.previousVersions.push({
        version: doc.version,
        storageKey: doc.storageKey,
        originalFileName: doc.originalFileName,
        mimeType: doc.mimeType,
        size: doc.size,
        uploadedBy: doc.uploadedBy,
        uploadedAt: doc.updatedAt,
      });
      doc.version += 1;
      doc.storageKey = saved.storageKey;
      doc.storageProvider = saved.provider;
      doc.originalFileName = file.name;
      doc.mimeType = file.type;
      doc.size = file.size;
      doc.uploadedBy = new mongoose.Types.ObjectId(admin.id);
      doc.uploadedByName = admin.fullName;
      const newName = formData.get("name");
      if (newName) doc.name = String(newName).trim();
      await doc.save();

      await recordAudit({
        actor: admin,
        action: "DOCUMENT_REPLACED",
        entityType: "employeeDocument",
        entityId: String(doc._id),
        summary: `Replaced ${doc.name} (v${doc.version}) for ${employee.fullName}`,
        req,
      });
    } else {
      const body = await req.json();
      if (body.name !== undefined) doc.name = String(body.name).trim();
      if (body.status !== undefined && ["verified", "pending_review", "archived"].includes(body.status)) {
        doc.status = body.status;
      }
      if (typeof body.allowEmployeeDownload === "boolean") {
        doc.allowEmployeeDownload = body.allowEmployeeDownload;
      }
      if (body.notes !== undefined) doc.notes = String(body.notes).trim();
      await doc.save();

      await recordAudit({
        actor: admin,
        action: "DOCUMENT_UPDATED",
        entityType: "employeeDocument",
        entityId: String(doc._id),
        summary: `Updated metadata/permissions for ${doc.name}`,
        after: body,
        req,
      });
    }

    const sanitized = doc.toObject();
    delete (sanitized as unknown as Record<string, unknown>).storageKey;
    return ok(sanitized);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // STRICT RBAC: Only Admin can delete official documents
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "document ID");

    await connectDB();
    const doc = await EmployeeDocument.findOne({ _id: id, isDeleted: false });
    if (!doc) throw new AppError("Document not found.", 404, "NOT_FOUND");

    doc.isDeleted = true;
    await doc.save();

    // Optionally clean file from disk if hard delete requested
    const { searchParams } = new URL(req.url);
    if (searchParams.get("purge") === "true") {
      await deletePrivateFile(doc.storageKey, doc.storageProvider);
    }

    await recordAudit({
      actor: admin,
      action: "DOCUMENT_DELETED",
      entityType: "employeeDocument",
      entityId: String(doc._id),
      summary: `Deleted document ${doc.name}`,
      req,
    });

    return ok({ deleted: true });
  } catch (err) {
    return fail(err);
  }
}
