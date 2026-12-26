import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { LeaveRequest } from "@/models/LeaveRequest";
import { Attendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { requireAuth } from "@/lib/auth";
import { leaveReviewSchema } from "@/lib/validators";
import { dayjs } from "@/lib/format";
import { notifyUser, recordAudit } from "@/lib/audit";
import { AppError, assertObjectId, fail, ok } from "@/lib/errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;
    assertObjectId(id, "leave request ID");

    const body = await req.json();
    await connectDB();

    const leave = await LeaveRequest.findById(id);
    if (!leave) throw new AppError("Leave request not found.", 404, "NOT_FOUND");

    // Employee can ONLY cancel their own pending leave — NEVER approve/reject!
    if (body.action === "cancel") {
      if (user.role !== "super_admin" && String(leave.employee) !== String(user.employeeId)) {
        throw new AppError("Forbidden.", 403, "FORBIDDEN");
      }
      if (leave.status !== "pending") {
        throw new AppError("Only pending leave requests can be cancelled.", 400, "INVALID_STATUS");
      }
      leave.status = "cancelled";
      await leave.save();
      return ok(leave);
    }

    // STRICT RBAC: Only Super Admin can approve or reject leave requests
    if (user.role !== "super_admin") {
      throw new AppError(
        "Employees are not authorized to approve or reject leave requests.",
        403,
        "FORBIDDEN"
      );
    }

    const parsed = leaveReviewSchema.parse(body);
    if (leave.status !== "pending") {
      throw new AppError(`This leave request has already been ${leave.status}.`, 400, "ALREADY_REVIEWED");
    }

    leave.status = parsed.status;
    if (typeof parsed.isPaid === "boolean") {
      leave.isPaid = leave.leaveType === "unpaid" ? false : parsed.isPaid;
    }
    leave.reviewedBy = new mongoose.Types.ObjectId(user.id);
    leave.reviewedByName = user.fullName;
    leave.reviewedAt = new Date();
    leave.reviewNote = parsed.reviewNote;
    await leave.save();

    // Sync approved leave dates into attendance collection without overwriting existing edits silently
    if (parsed.status === "approved") {
      let cursor = dayjs(leave.startDate);
      const end = dayjs(leave.endDate);
      while (cursor.isBefore(end, "day") || cursor.isSame(end, "day")) {
        const ds = cursor.format("YYYY-MM-DD");
        const existing = await Attendance.findOne({ employee: leave.employee, date: ds });
        if (!existing) {
          await Attendance.create({
            employee: leave.employee,
            date: ds,
            month: ds.slice(0, 7),
            status: "approved_leave",
            remarks: `Approved ${leave.leaveType} leave${leave.isPaid ? " (Paid)" : " (Unpaid)"}`,
            linkedLeave: leave._id,
            markedBy: user.id,
          });
        } else if (existing.status === "absent") {
          existing.editHistory.push({
            previousStatus: existing.status,
            newStatus: "approved_leave",
            reason: `Synced from approved leave request #${leave._id}`,
            editedBy: new mongoose.Types.ObjectId(user.id),
            editedByName: user.fullName,
            editedAt: new Date(),
          });
          existing.status = "approved_leave";
          existing.linkedLeave = leave._id;
          await existing.save();
        }
        cursor = cursor.add(1, "day");
      }
    }

    const emp = await Employee.findById(leave.employee).select("fullName user").lean();
    if (emp?.user) {
      await notifyUser({
        userId: String(emp.user),
        type: "leave_updated",
        title: `Leave Request ${parsed.status === "approved" ? "Approved" : "Rejected"}`,
        message: `Your ${leave.leaveType} leave (${leave.startDate} to ${leave.endDate}) has been ${parsed.status}.${parsed.reviewNote ? ` Note: ${parsed.reviewNote}` : ""}`,
        link: "/employee/leaves",
      });
    }

    await recordAudit({
      actor: user,
      action: parsed.status === "approved" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
      entityType: "leaveRequest",
      entityId: String(leave._id),
      summary: `${parsed.status.toUpperCase()} leave request for ${emp?.fullName ?? ""} (${leave.startDate} to ${leave.endDate})`,
      reason: parsed.reviewNote,
      req,
    });

    return ok(leave);
  } catch (err) {
    return fail(err);
  }
}
