import mongoose, { Schema, Document, Model } from "mongoose";

export type LeaveType = "paid" | "casual" | "sick" | "emergency" | "unpaid" | "other";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface ILeaveRequest extends Document {
  employee: mongoose.Types.ObjectId;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  numberOfDays: number;
  reason: string;
  supportingDocument?: mongoose.Types.ObjectId | null;
  status: LeaveStatus;
  isPaid: boolean;
  reviewedBy?: mongoose.Types.ObjectId | null;
  reviewedByName?: string;
  reviewedAt?: Date | null;
  reviewNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const LeaveRequestSchema = new Schema<ILeaveRequest>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    leaveType: {
      type: String,
      enum: ["paid", "casual", "sick", "emergency", "unpaid", "other"],
      required: true,
    },
    startDate: { type: String, required: true, index: true },
    endDate: { type: String, required: true },
    numberOfDays: { type: Number, required: true, min: 0.5 },
    reason: { type: String, required: true, trim: true },
    supportingDocument: { type: Schema.Types.ObjectId, ref: "EmployeeDocument", default: null },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
      default: "pending",
      index: true,
    },
    isPaid: { type: Boolean, default: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedByName: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: "" },
  },
  { timestamps: true }
);

LeaveRequestSchema.index({ employee: 1, startDate: -1 });

export const LeaveRequest: Model<ILeaveRequest> =
  mongoose.models.LeaveRequest || mongoose.model<ILeaveRequest>("LeaveRequest", LeaveRequestSchema);
