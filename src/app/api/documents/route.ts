import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { EmployeeDocument } from "@/models/EmployeeDocument";
import { Employee } from "@/models/Employee";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { savePrivateFile, validateUploadFile } from "@/lib/storage";
import { notifyUser, recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";
import { DOCUMENT_CATEGORIES } from "@/lib/constants";

const VALID_CATEGORIES = new Set<string>(DOCUMENT_CATEGORIES.map((c) => c.value));

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const requestedEmpId = searchParams.get("employeeId");
    const category = searchParams.get("category");
    const search = (searchParams.get("search") || "").trim();

    const filter: Record<string, unknown> = { isDeleted: false };

    if (user.role === "super_admin") {
      if (requestedEmpId && requestedEmpId !== "all") {
        assertObjectId(requestedEmpId, "employee ID");
        filter.employee = requestedEmpId;
      }
    } else {
      // STRICT ISOLATION: Employees can ONLY list their own documents
      if (!user.employeeId) return ok([]);
      if (requestedEmpId && requestedEmpId !== user.employeeId) {
        throw new AppError("You cannot view another employee's documents.", 403, "FORBIDDEN");
      }
      filter.employee = user.employeeId;
    }

    if (category && category !== "all") filter.category = category;
    if (search) {
      filter.name = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }

    const docs = await EmployeeDocument.find(filter)
      .populate("employee", "fullName employeeCode department designation")
      .sort({ createdAt: -1 })
      .select("-storageKey -previousVersions.storageKey")
      .lean();

    return ok(docs);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    // STRICT RBAC: Employees can NEVER upload official documents
    const admin = await requireAdmin(req);
    const formData = await req.formData();

    const file = formData.get("file") as File | null;
    const employeeId = String(formData.get("employeeId") || "");
    const name = String(formData.get("name") || "").trim();
    const category = String(formData.get("category") || "other");
    const notes = String(formData.get("notes") || "").trim();
    const allowEmployeeDownload = String(formData.get("allowEmployeeDownload") ?? "true") !== "false";

    if (!file) throw new AppError("Please select a file to upload.", 400, "MISSING_FILE");
    validateUploadFile(file);
    assertObjectId(employeeId, "employee ID");

    if (!VALID_CATEGORIES.has(category)) {
      throw new AppError("Invalid document category.", 400, "INVALID_CATEGORY");
    }

    await connectDB();
    const employee = await Employee.findById(employeeId);
    if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await savePrivateFile(buffer, employee.employeeCode, file.name, file.type);

    const doc = await EmployeeDocument.create({
      employee: employee._id,
      name: name || file.name,
      category,
      originalFileName: file.name,
      storageKey: saved.storageKey,
      storageProvider: saved.provider,
      mimeType: file.type,
      size: file.size,
      uploadedBy: admin.id,
      uploadedByName: admin.fullName,
      status: "verified",
      allowEmployeeDownload,
      notes,
      version: 1,
    });

    if (employee.user) {
      await notifyUser({
        userId: String(employee.user),
        type: "document_uploaded",
        title: "New Document Uploaded",
        message: `${doc.name} has been added to your employee profile by HR.`,
        link: "/employee/documents",
      });
    }

    await recordAudit({
      actor: admin,
      action: "DOCUMENT_UPLOADED",
      entityType: "employeeDocument",
      entityId: String(doc._id),
      summary: `Uploaded ${doc.name} (${category}) for ${employee.fullName} (${employee.employeeCode})`,
      req,
    });

    const sanitized = doc.toObject();
    delete (sanitized as unknown as Record<string, unknown>).storageKey;
    return ok(sanitized, 201);
  } catch (err) {
    return fail(err);
  }
}
