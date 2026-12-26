import mongoose, { Schema, Document, Model } from "mongoose";

export interface IAnnouncement extends Document {
  title: string;
  body: string;
  category: "general" | "policy" | "holiday" | "event" | "payroll" | "urgent";
  priority: "normal" | "important" | "urgent";
  targetDepartments: string[]; // empty means all departments
  publishedBy: mongoose.Types.ObjectId;
  publishedByName: string;
  publishedAt: Date;
  expiresAt?: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AnnouncementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["general", "policy", "holiday", "event", "payroll", "urgent"],
      default: "general",
    },
    priority: {
      type: String,
      enum: ["normal", "important", "urgent"],
      default: "normal",
    },
    targetDepartments: { type: [String], default: [] },
    publishedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    publishedByName: { type: String, required: true },
    publishedAt: { type: Date, default: Date.now, index: true },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Announcement: Model<IAnnouncement> =
  mongoose.models.Announcement ||
  mongoose.model<IAnnouncement>("Announcement", AnnouncementSchema);
