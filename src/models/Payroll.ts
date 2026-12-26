import mongoose, { Schema, Document, Model } from "mongoose";

export type PayrollStatus = "draft" | "reviewed" | "finalized";
export type PaymentStatus = "pending" | "processed" | "paid";

export interface IPayrollAdjustment {
  type: "earning" | "deduction";
  label: string;
  amount: number;
  reason: string;
  appliedBy: mongoose.Types.ObjectId;
  appliedByName: string;
  appliedAt: Date;
}

export interface IPayroll extends Document {
  month: string; // YYYY-MM
  employee: mongoose.Types.ObjectId;
  salaryStructure?: mongoose.Types.ObjectId | null;
  status: PayrollStatus;
  paymentStatus: PaymentStatus;
  paidAt?: Date | null;
  lockedAt?: Date | null;
  lockedBy?: mongoose.Types.ObjectId | null;
  lockedByName?: string;
  calculationRulesSnapshot: {
    salaryDivisorMode: "calendar_days" | "fixed_30" | "working_days";
    divisor: number;
    monthlyFixedSalary: number;
    halfDayDeductionFactor: number;
    shortLeaveMonthlyLimit: number;
    shortLeaveMaxHours: number;
    shortLeaveDeductionMode: "hourly" | "half_day_per_excess" | "fixed_per_excess";
    shortLeaveFixedDeduction: number;
    overtimeRatePerHour: number;
    pfApplicable: boolean;
    pfEmployeeRate: number;
    esiApplicable: boolean;
    esiEmployeeRate: number;
  };
  metrics: {
    calendarDays: number;
    scheduledWorkingDays: number;
    salaryDivisor: number;
    dailySalary: number;
    hourlySalary: number;
    presentDays: number;
    halfDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    absentDays: number;
    weeklyOffDays: number;
    holidayDays: number;
    payableDays: number;
    lateArrivals: number;
    shortLeaveApprovedCount: number;
    shortLeaveWithinAllowance: number;
    shortLeaveExceedingAllowance: number;
    excessShortLeaveMinutes: number;
    overtimeHours: number;
  };
  earnings: {
    basicSalary: number;
    hra: number;
    otherAllowances: number;
    incentives: number;
    overtime: number;
    bonus: number;
    adjustmentAdditions: number;
    grossSalary: number;
  };
  deductions: {
    unpaidLeaveDeduction: number;
    absentDeduction: number;
    halfDayDeduction: number;
    shortLeaveDeduction: number;
    pfDeduction: number;
    esiDeduction: number;
    otherDeductions: number;
    adjustmentDeductions: number;
    totalDeductions: number;
  };
  netSalary: number;
  adjustments: IPayrollAdjustment[];
  remarks?: string;
  generatedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AdjustmentSchema = new Schema<IPayrollAdjustment>(
  {
    type: { type: String, enum: ["earning", "deduction"], required: true },
    label: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true },
    appliedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    appliedByName: { type: String, required: true },
    appliedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const PayrollSchema = new Schema<IPayroll>(
  {
    month: { type: String, required: true, index: true },
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    salaryStructure: { type: Schema.Types.ObjectId, ref: "SalaryStructure", default: null },
    status: { type: String, enum: ["draft", "reviewed", "finalized"], default: "draft", index: true },
    paymentStatus: { type: String, enum: ["pending", "processed", "paid"], default: "pending" },
    paidAt: { type: Date, default: null },
    lockedAt: { type: Date, default: null },
    lockedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lockedByName: { type: String, default: "" },
    calculationRulesSnapshot: {
      salaryDivisorMode: {
        type: String,
        enum: ["calendar_days", "fixed_30", "working_days"],
        required: true,
      },
      divisor: { type: Number, required: true },
      monthlyFixedSalary: { type: Number, required: true },
      halfDayDeductionFactor: { type: Number, default: 0.5 },
      shortLeaveMonthlyLimit: { type: Number, default: 2 },
      shortLeaveMaxHours: { type: Number, default: 2 },
      shortLeaveDeductionMode: {
        type: String,
        enum: ["hourly", "half_day_per_excess", "fixed_per_excess"],
        default: "hourly",
      },
      shortLeaveFixedDeduction: { type: Number, default: 0 },
      overtimeRatePerHour: { type: Number, default: 0 },
      pfApplicable: { type: Boolean, default: false },
      pfEmployeeRate: { type: Number, default: 12 },
      esiApplicable: { type: Boolean, default: false },
      esiEmployeeRate: { type: Number, default: 0.75 },
    },
    metrics: {
      calendarDays: { type: Number, default: 0 },
      scheduledWorkingDays: { type: Number, default: 0 },
      salaryDivisor: { type: Number, default: 0 },
      dailySalary: { type: Number, default: 0 },
      hourlySalary: { type: Number, default: 0 },
      presentDays: { type: Number, default: 0 },
      halfDays: { type: Number, default: 0 },
      paidLeaveDays: { type: Number, default: 0 },
      unpaidLeaveDays: { type: Number, default: 0 },
      absentDays: { type: Number, default: 0 },
      weeklyOffDays: { type: Number, default: 0 },
      holidayDays: { type: Number, default: 0 },
      payableDays: { type: Number, default: 0 },
      lateArrivals: { type: Number, default: 0 },
      shortLeaveApprovedCount: { type: Number, default: 0 },
      shortLeaveWithinAllowance: { type: Number, default: 0 },
      shortLeaveExceedingAllowance: { type: Number, default: 0 },
      excessShortLeaveMinutes: { type: Number, default: 0 },
      overtimeHours: { type: Number, default: 0 },
    },
    earnings: {
      basicSalary: { type: Number, default: 0 },
      hra: { type: Number, default: 0 },
      otherAllowances: { type: Number, default: 0 },
      incentives: { type: Number, default: 0 },
      overtime: { type: Number, default: 0 },
      bonus: { type: Number, default: 0 },
      adjustmentAdditions: { type: Number, default: 0 },
      grossSalary: { type: Number, default: 0 },
    },
    deductions: {
      unpaidLeaveDeduction: { type: Number, default: 0 },
      absentDeduction: { type: Number, default: 0 },
      halfDayDeduction: { type: Number, default: 0 },
      shortLeaveDeduction: { type: Number, default: 0 },
      pfDeduction: { type: Number, default: 0 },
      esiDeduction: { type: Number, default: 0 },
      otherDeductions: { type: Number, default: 0 },
      adjustmentDeductions: { type: Number, default: 0 },
      totalDeductions: { type: Number, default: 0 },
    },
    netSalary: { type: Number, default: 0 },
    adjustments: { type: [AdjustmentSchema], default: [] },
    remarks: { type: String, default: "" },
    generatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

PayrollSchema.index({ month: 1, employee: 1 }, { unique: true });

export const Payroll: Model<IPayroll> =
  mongoose.models.Payroll || mongoose.model<IPayroll>("Payroll", PayrollSchema);
