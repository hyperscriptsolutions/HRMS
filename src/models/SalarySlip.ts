import mongoose, { Schema, Document, Model } from "mongoose";

export interface ISalarySlip extends Document {
  payroll: mongoose.Types.ObjectId;
  employee: mongoose.Types.ObjectId;
  month: string; // YYYY-MM
  slipNumber: string;
  snapshot: {
    company: {
      name: string;
      address: string;
      email: string;
      phone: string;
      website: string;
      gstOrCin?: string;
    };
    employee: {
      employeeCode: string;
      fullName: string;
      designation: string;
      department: string;
      joiningDate: string;
      paymentMethod: string;
      bankAccountNumber?: string;
      panNumber?: string;
    };
    metrics: Record<string, number>;
    earnings: Record<string, number>;
    deductions: Record<string, number>;
    netSalary: number;
    paymentStatus: string;
    adjustments: Array<{
      type: string;
      label: string;
      amount: number;
      reason: string;
      appliedAt: string;
    }>;
  };
  generatedBy: mongoose.Types.ObjectId;
  generatedByName: string;
  generatedAt: Date;
  isVisibleToEmployee: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SalarySlipSchema = new Schema<ISalarySlip>(
  {
    payroll: { type: Schema.Types.ObjectId, ref: "Payroll", required: true, unique: true },
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    month: { type: String, required: true, index: true },
    slipNumber: { type: String, required: true, unique: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    generatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    generatedByName: { type: String, required: true },
    generatedAt: { type: Date, default: Date.now },
    isVisibleToEmployee: { type: Boolean, default: true },
  },
  { timestamps: true }
);

SalarySlipSchema.index({ employee: 1, month: -1 });

export const SalarySlip: Model<ISalarySlip> =
  mongoose.models.SalarySlip || mongoose.model<ISalarySlip>("SalarySlip", SalarySlipSchema);
