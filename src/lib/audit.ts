import { AuditLog } from "@/models/AuditLog";
import { Notification } from "@/models/Notification";
import type { SessionUser } from "./auth";
import { getClientIp } from "./rate-limit";

export interface AuditInput {
  actor?: SessionUser | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  req?: Request;
}

export async function recordAudit(input: AuditInput) {
  try {
    await AuditLog.create({
      actorUser: input.actor?.id || null,
      actorEmail: input.actor?.email || input.actorEmail || "system",
      actorRole: input.actor?.role || input.actorRole || "system",
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId || "",
      summary: input.summary,
      before: input.before,
      after: input.after,
      reason: input.reason || "",
      ipAddress: input.req ? getClientIp(input.req) : "",
    });
  } catch (err) {
    console.error("[AuditLog Error]", err);
  }
}

export async function notifyUser(params: {
  userId: string;
  type:
    | "leave_updated"
    | "short_leave_updated"
    | "salary_slip_generated"
    | "announcement_published"
    | "document_uploaded"
    | "system";
  title: string;
  message: string;
  link?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await Notification.create({
      recipientUser: params.userId,
      recipientRole: null,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link || "",
      metadata: params.metadata || {},
    });
  } catch (err) {
    console.error("[Notification Error]", err);
  }
}

export async function notifyAdmins(params: {
  type:
    | "leave_requested"
    | "short_leave_requested"
    | "attendance_incomplete"
    | "payroll_ready"
    | "system";
  title: string;
  message: string;
  link?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await Notification.create({
      recipientUser: null,
      recipientRole: "super_admin",
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link || "",
      metadata: params.metadata || {},
    });
  } catch (err) {
    console.error("[Admin Notification Error]", err);
  }
}
