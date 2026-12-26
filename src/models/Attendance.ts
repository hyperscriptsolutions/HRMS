import mongoose, { Schema, Document, Model } from "mongoose";

export type AttendanceStatus =
  | "present"
  | "absent"
  | "half_day"
  | "short_leave"
  | "approved_leave"
  | "weekly_off"
  | "holiday";

export interface IAttendanceEditEntry {
  previousStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  previousCheckIn?: string;
  newCheckIn?: string;
  previousCheckOut?: string;
  newCheckOut?: string;
  reason: string;
  editedBy: mongoose.Types.ObjectId;
  editedByName: string;
  editedAt: Date;
}

export interface IAttendance extends Document {
  employee: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  status: AttendanceStatus;
  checkIn?: string; // HH:mm
  checkOut?: string; // HH:mm
  workingMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  remarks?: string;
  linkedLeave?: mongoose.Types.ObjectId | null;
  linkedShortLeave?: mongoose.Types.ObjectId | null;
  markedBy: mongoose.Types.ObjectId;
  editHistory: IAttendanceEditEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const EditEntrySchema = new Schema<IAttendanceEditEntry>(
  {
    previousStatus: { type: String, required: true },
    newStatus: { type: String, required: true },
    previousCheckIn: { type: String, default: "" },
    newCheckIn: { type: String, default: "" },
    previousCheckOut: { type: String, default: "" },
    newCheckOut: { type: String, default: "" },
    reason: { type: String, required: true },
    editedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    editedByName: { type: String, required: true },
    editedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const AttendanceSchema = new Schema<IAttendance>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    date: { type: String, required: true, index: true },
    month: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["present", "absent", "half_day", "short_leave", "approved_leave", "weekly_off", "holiday"],
      required: true,
    },
    checkIn: { type: String, default: "" },
    checkOut: { type: String, default: "" },
    workingMinutes: { type: Number, default: 0, min: 0 },
    lateMinutes: { type: Number, default: 0, min: 0 },
    earlyDepartureMinutes: { type: Number, default: 0, min: 0 },
    overtimeMinutes: { type: Number, default: 0, min: 0 },
    remarks: { type: String, default: "" },
    linkedLeave: { type: Schema.Types.ObjectId, ref: "LeaveRequest", default: null },
    linkedShortLeave: { type: Schema.Types.ObjectId, ref: "ShortLeaveRequest", default: null },
    markedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    editHistory: { type: [EditEntrySchema], default: [] },
  },
  { timestamps: true }
);

// Prevent duplicate attendance records for the same employee and date
AttendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
AttendanceSchema.index({ month: 1, status: 1 });

export const Attendance: Model<IAttendance> =
  mongoose.models.Attendance || mongoose.model<IAttendance>("Attendance", AttendanceSchema);
