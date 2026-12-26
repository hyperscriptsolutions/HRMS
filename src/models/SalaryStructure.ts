import mongoose, { Schema, Document, Model } from "mongoose";

export interface ISalaryStructure extends Document {
  employee: mongoose.Types.ObjectId;
  effectiveFrom: string; // YYYY-MM-DD
  monthlyFixedSalary: number;
  basicSalary: number;
  hra: number;
  otherAllowances: number;
  defaultIncentives: number;
  overtimeRatePerHour: number;
  pfApplicable: boolean;
  pfEmployeeRate: number;
  esiApplicable: boolean;
  esiEmployeeRate: number;
  paymentMethod: "bank_transfer" | "upi" | "cash" | "cheque";
  notes?: string;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SalaryStructureSchema = new Schema<ISalaryStructure>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true, index: true },
    effectiveFrom: { type: String, required: true, index: true },
    monthlyFixedSalary: { type: Number, required: true, min: 0 },
    basicSalary: { type: Number, required: true, min: 0 },
    hra: { type: Number, default: 0, min: 0 },
    otherAllowances: { type: Number, default: 0, min: 0 },
    defaultIncentives: { type: Number, default: 0, min: 0 },
    overtimeRatePerHour: { type: Number, default: 0, min: 0 },
    pfApplicable: { type: Boolean, default: false },
    pfEmployeeRate: { type: Number, default: 12, min: 0, max: 100 },
    esiApplicable: { type: Boolean, default: false },
    esiEmployeeRate: { type: Number, default: 0.75, min: 0, max: 100 },
    paymentMethod: {
      type: String,
      enum: ["bank_transfer", "upi", "cash", "cheque"],
      default: "bank_transfer",
    },
    notes: { type: String, default: "" },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

SalaryStructureSchema.index({ employee: 1, effectiveFrom: -1 });

export const SalaryStructure: Model<ISalaryStructure> =
  mongoose.models.SalaryStructure ||
  mongoose.model<ISalaryStructure>("SalaryStructure", SalaryStructureSchema);
