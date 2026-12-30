import mongoose, { Schema, Document, Model } from "mongoose";

export interface IHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  type: "public" | "company" | "optional";
}

export interface ICompanySettings extends Document {
  key: string; // singleton "default"
  companyName: string;
  legalName: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  gstOrCin: string;
  employeeIdPrefix: string;
  workingDays: string[];
  weeklyOffDays: string[];
  shiftStart: string;
  shiftEnd: string;
  standardWorkHoursPerDay: number;
  lateGraceMinutes: number;
  earlyDepartureGraceMinutes: number;
  halfDayThresholdMinutes: number;
  holidays: IHoliday[];
  shortLeavePolicy: {
    monthlyLimit: number;
    maxHoursPerLeave: number;
    deductAfterLimit: boolean;
    deductionMode: "hourly" | "half_day_per_excess" | "fixed_per_excess";
    fixedDeductionAmount: number;
  };
  leavePolicy: {
    monthlyPaidLeaves: number;
    monthlyCasualLeaves: number;
    monthlySickLeaves: number;
    monthlyEmergencyLeaves: number;
    annualCasualLeaves: number;
    annualSickLeaves: number;
    annualEmergencyLeaves: number;
    paidLeaveTypes: string[];
  };
  payrollPolicy: {
    salaryDivisorMode: "calendar_days" | "fixed_30" | "working_days";
    halfDayDeductionFactor: number;
    deductUnapprovedAbsents: boolean;
    treatUnmarkedAsAbsent: boolean;
    pfDefaultRate: number;
    esiDefaultRate: number;
    overtimeMultiplier: number;
  };
  updatedAt: Date;
}

const HolidaySchema = new Schema<IHoliday>(
  {
    date: { type: String, required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ["public", "company", "optional"], default: "public" },
  },
  { _id: false }
);

const CompanySettingsSchema = new Schema<ICompanySettings>(
  {
    key: { type: String, default: "default", unique: true },
    companyName: { type: String, default: "Hyperscript Solutions" },
    legalName: { type: String, default: "Hyperscript Solutions Pvt. Ltd." },
    address: { type: String, default: "Tech Park Plaza, Sector 62, Noida, UP 201309, India" },
    email: { type: String, default: "hr@hyperscriptsolutions.com" },
    phone: { type: String, default: "+91 120 456 7890" },
    website: { type: String, default: "https://hyperscriptsolutions.com" },
    gstOrCin: { type: String, default: "U72900UP2022PTC168421" },
    employeeIdPrefix: { type: String, default: "HS" },
    workingDays: {
      type: [String],
      default: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    },
    weeklyOffDays: { type: [String], default: ["Sunday"] },
    shiftStart: { type: String, default: "09:30" },
    shiftEnd: { type: String, default: "18:30" },
    standardWorkHoursPerDay: { type: Number, default: 8 },
    lateGraceMinutes: { type: Number, default: 15 },
    earlyDepartureGraceMinutes: { type: Number, default: 15 },
    halfDayThresholdMinutes: { type: Number, default: 240 },
    holidays: { type: [HolidaySchema], default: [] },
    shortLeavePolicy: {
      monthlyLimit: { type: Number, default: 2, min: 0 },
      maxHoursPerLeave: { type: Number, default: 2, min: 0.5 },
      deductAfterLimit: { type: Boolean, default: true },
      deductionMode: {
        type: String,
        enum: ["hourly", "half_day_per_excess", "fixed_per_excess"],
        default: "hourly",
      },
      fixedDeductionAmount: { type: Number, default: 300, min: 0 },
    },
    leavePolicy: {
      monthlyPaidLeaves: { type: Number, default: 1, min: 0 },
      monthlyCasualLeaves: { type: Number, default: 1, min: 0 },
      monthlySickLeaves: { type: Number, default: 1, min: 0 },
      monthlyEmergencyLeaves: { type: Number, default: 0, min: 0 },
      annualCasualLeaves: { type: Number, default: 12, min: 0 },
      annualSickLeaves: { type: Number, default: 8, min: 0 },
      annualEmergencyLeaves: { type: Number, default: 4, min: 0 },
      paidLeaveTypes: { type: [String], default: ["paid", "casual", "sick", "emergency"] },
    },
    payrollPolicy: {
      salaryDivisorMode: {
        type: String,
        enum: ["calendar_days", "fixed_30", "working_days"],
        default: "working_days",
      },
      halfDayDeductionFactor: { type: Number, default: 0.5, min: 0, max: 1 },
      deductUnapprovedAbsents: { type: Boolean, default: true },
      treatUnmarkedAsAbsent: { type: Boolean, default: false },
      pfDefaultRate: { type: Number, default: 12, min: 0, max: 100 },
      esiDefaultRate: { type: Number, default: 0.75, min: 0, max: 100 },
      overtimeMultiplier: { type: Number, default: 1.5, min: 1 },
    },
  },
  { timestamps: true }
);

export const CompanySettings: Model<ICompanySettings> =
  mongoose.models.CompanySettings ||
  mongoose.model<ICompanySettings>("CompanySettings", CompanySettingsSchema);
