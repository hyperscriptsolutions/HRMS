import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Employee } from "@/models/Employee";
import { assertSelfOrAdmin, requireAdmin, requireAuth } from "@/lib/auth";
import { deletePrivateFile, readPrivateFile, savePrivateFile } from "@/lib/storage";
import { recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;
    assertObjectId(id, "employee ID");
    assertSelfOrAdmin(user, id);

    await connectDB();
    const employee = await Employee.findById(id).select("profilePhotoUrl").lean();
    if (!employee || !employee.profilePhotoUrl) {
      throw new AppError("Profile photo not found.", 404, "NOT_FOUND");
    }

    // Stored privately using storageKey encoded in query param? No — extract key from our private convention:
    // Format stored in EmployeeDocument or profilePhotoUrl. Let's read key from query or metadata:
    const stored = employee.profilePhotoUrl;
    if (
      !stored.startsWith("private:") &&
      !stored.startsWith("gridfs:") &&
      !stored.startsWith("cloudinary:")
    ) {
      // External URL fallback if ever used
      return NextResponse.redirect(stored);
    }

    const [prefix, mimeType, storageKey] = stored.split("|");
    if (!storageKey) throw new AppError("Photo missing.", 404, "NOT_FOUND");

    const provider =
      prefix === "cloudinary:" ? "cloudinary" : prefix === "gridfs:" ? "gridfs" : "local";
    const buffer = await readPrivateFile(storageKey, provider);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType || "image/jpeg",
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await context.params;
    assertObjectId(id, "employee ID");

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file || file.size === 0) {
      throw new AppError("Please select a photo image.", 400, "MISSING_FILE");
    }
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      throw new AppError("Only JPG, PNG, and WEBP images are allowed.", 400, "UNSUPPORTED_FILE_TYPE");
    }
    if (file.size > MAX_PHOTO_SIZE) {
      throw new AppError("Profile photo must be 5 MB or smaller.", 400, "FILE_TOO_LARGE");
    }

    await connectDB();
    const employee = await Employee.findById(id);
    if (!employee) throw new AppError("Employee not found.", 404, "NOT_FOUND");

    const oldStored = employee.profilePhotoUrl;
    if (
      oldStored?.startsWith("private:") ||
      oldStored?.startsWith("gridfs:") ||
      oldStored?.startsWith("cloudinary:")
    ) {
      const [oldPrefix, , oldKey] = oldStored.split("|");
      if (oldKey) {
        const oldProvider =
          oldPrefix === "cloudinary:" ? "cloudinary" : oldPrefix === "gridfs:" ? "gridfs" : "local";
        await deletePrivateFile(oldKey, oldProvider);
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await savePrivateFile(
      buffer,
      `${employee.employeeCode}-photo`,
      file.name,
      file.type
    );
    const prefix = saved.provider === "cloudinary" ? "cloudinary:" : "gridfs:";
    employee.profilePhotoUrl = `${prefix}|${file.type}|${saved.storageKey}`;
    await employee.save();

    await recordAudit({
      actor: admin,
      action: "EMPLOYEE_PHOTO_UPDATED",
      entityType: "employee",
      entityId: String(employee._id),
      summary: `Updated profile photo for ${employee.fullName} (${employee.employeeCode})`,
      req,
    });

    return ok({
      photoUrl: `/api/employees/${employee._id}/photo?v=${Date.now()}`,
    });
  } catch (err) {
    return fail(err);
  }
}
