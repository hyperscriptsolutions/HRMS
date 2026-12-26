import mongoose, { Schema, Document, Model } from "mongoose";

export type ShortLeaveStatus = "pending" | "approved" | "rejected";
export type ShortLeaveCategory = "within_allowance" | "exceeding_allowance" | "unapproved";

export interface IShortLeaveModification {
  previousFromTime: string;
  previousToTime: string;
  previousDurationMinutes: number;
  newFromTime: string;
  newToTime: string;
  newDurationMinutes: number;
  reason: string;
  modifiedBy: mongoose.Types.ObjectId;
  modifiedByName: string;
  modifiedAt: Date;
}

export interface IShortLeaveRequest extends Document {
  employee: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  fromTime: string; // HH:mm
  toTime: string; // HH:mm
  durationMinutes: number;
  reason: string;
  status: ShortLeaveStatus;
  category: ShortLeaveCategory;
  deductionMinutes: number;
  modificationHistory: IShortLeaveModification[];
  reviewedBy?: mongoose.Types.ObjectId | null;
  reviewedByName?: string;
  reviewedAt?: Date | null;
  reviewNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ModSchema = new Schema<IShortLeaveModification>(
  {
    previousFromTime: { type: String, required: true },
    previousToTime: { type: String, required: true },
    previousDurationMinutes: { type: Number, required: true },
    newFromTime: { type: String, required: true },
    newToTime: { type: String, required: true },
    newDurationMinutes: { type: Number, required: true },
    reason: { type: String, required: true },
    modifiedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    modifiedByName: { type: String, required: true },
    modifiedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ShortLeaveRequestSchema = new Schema<IShortLeaveRequest>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    date: { type: String, required: true, index: true },
    month: { type: String, required: true, index: true },
    fromTime: { type: String, required: true },
    toTime: { type: String, required: true },
    durationMinutes: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    category: {
      type: String,
      enum: ["within_allowance", "exceeding_allowance", "unapproved"],
      default: "unapproved",
    },
    deductionMinutes: { type: Number, default: 0, min: 0 },
    modificationHistory: { type: [ModSchema], default: [] },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedByName: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: "" },
  },
  { timestamps: true }
);

ShortLeaveRequestSchema.index({ employee: 1, month: 1 });

export const ShortLeaveRequest: Model<IShortLeaveRequest> =
  mongoose.models.ShortLeaveRequest ||
  mongoose.model<IShortLeaveRequest>("ShortLeaveRequest", ShortLeaveRequestSchema);
