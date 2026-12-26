import mongoose, { Schema, Document, Model } from "mongoose";

export interface INotification extends Document {
  recipientUser?: mongoose.Types.ObjectId | null;
  recipientRole?: "super_admin" | "employee" | null;
  type:
    | "leave_requested"
    | "leave_updated"
    | "short_leave_requested"
    | "short_leave_updated"
    | "salary_slip_generated"
    | "announcement_published"
    | "attendance_incomplete"
    | "payroll_ready"
    | "document_uploaded"
    | "system";
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  readBy: mongoose.Types.ObjectId[];
  readAt?: Date | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipientUser: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    recipientRole: { type: String, enum: ["super_admin", "employee", null], default: null, index: true },
    type: {
      type: String,
      enum: [
        "leave_requested",
        "leave_updated",
        "short_leave_requested",
        "short_leave_updated",
        "salary_slip_generated",
        "announcement_published",
        "attendance_incomplete",
        "payroll_ready",
        "document_uploaded",
        "system",
      ],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: { type: String, default: "" },
    isRead: { type: Boolean, default: false, index: true },
    readBy: { type: [Schema.Types.ObjectId], default: [] },
    readAt: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

NotificationSchema.index({ recipientUser: 1, createdAt: -1 });
NotificationSchema.index({ recipientRole: 1, createdAt: -1 });

export const Notification: Model<INotification> =
  mongoose.models.Notification ||
  mongoose.model<INotification>("Notification", NotificationSchema);
