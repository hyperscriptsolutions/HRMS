import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { AuditLog } from "@/models/AuditLog";
import { requireAdmin } from "@/lib/auth";
import { fail, ok } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    await connectDB();

    const { searchParams } = new URL(req.url);
    const limit = Math.min(200, Math.max(10, Number(searchParams.get("limit") || 50)));
    const entityType = searchParams.get("entityType");

    const filter: Record<string, unknown> = {};
    if (entityType && entityType !== "all") filter.entityType = entityType;

    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    return ok(logs);
  } catch (err) {
    return fail(err);
  }
}
